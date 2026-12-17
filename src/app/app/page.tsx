"use client";

// Страница /app — это «зал» (frontend): выбор продуктов, фильтры и карточки рецептов.
// Выбор запоминается в браузере, поэтому при следующем визите всё уже отмечено.
import { useEffect, useRef, useState } from "react";
import { RecipeCard } from "@/components/RecipeCard";
import { TopBar } from "@/components/TopBar";
import { CUISINES, DIETS, EXCLUDES, LEVELS, PRODUCTS } from "@/lib/i18n";
import type { Recipe } from "@/lib/recipe";
import { useLang, usePersistent } from "@/lib/store";

const TIMES = [15, 30, 60];
const SERVINGS = [1, 2, 3, 4, 5, 6];
const MIN_PRODUCTS = 2;

type Prefs = {
  products: string[]; // ключи продуктов из списка (chicken, rice…)
  custom: { name: string; on: boolean }[]; // свои продукты
  cuisine: string;
  time: number;
  servings: number;
  exclude: string[];
  level: string;
  diet: string; // уровень диетичности: any / light / diet / strict
};

// Значения по умолчанию объявлены вне компонента — так хранилище работает стабильно.
const DEFAULT_PREFS: Prefs = {
  products: [],
  custom: [],
  cuisine: "any",
  time: 30,
  servings: 2,
  exclude: [],
  level: "normal",
  diet: "any",
};
const NO_RECIPES: Recipe[] = [];

// Общий стиль кнопок-переключателей.
function chip(active: boolean, accent = false) {
  const on = accent ? "border-accent bg-accent text-white" : "border-foreground bg-foreground text-background";
  return `rounded-full border px-4 py-2.5 text-base transition ${active ? on : "border-line hover:border-foreground"}`;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-medium uppercase tracking-widest text-muted">{children}</h2>;
}

export default function CookPage() {
  const { lang, t } = useLang();
  const [stored, setPrefs] = usePersistent<Prefs>("prefs", DEFAULT_PREFS);
  const prefs = { ...DEFAULT_PREFS, ...stored }; // на случай старых сохранённых данных
  const [recipes, setRecipes] = usePersistent<Recipe[]>("lastRecipes", NO_RECIPES);
  const [query, setQuery] = useState("");
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState("");
  // «Другой вариант»: какая карточка сейчас меняется и ошибка именно этой карточки.
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [replaceError, setReplaceError] = useState<{ index: number; code: string } | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const update = (patch: Partial<Prefs>) => setPrefs((prev) => ({ ...DEFAULT_PREFS, ...prev, ...patch }));
  const toggleIn = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  // Названия выбранных продуктов на текущем языке + свои продукты.
  const chosenNames = [
    ...PRODUCTS.filter((p) => prefs.products.includes(p.key)).map((p) => p.name[lang]),
    ...prefs.custom.filter((c) => c.on).map((c) => c.name),
  ];
  const missing = Math.max(0, MIN_PRODUCTS - chosenNames.length);
  const canSubmit = missing === 0 && !loading && replacingIndex === null;

  // Поиск: показываем только подходящие продукты.
  const q = query.trim().toLowerCase();
  const visibleProducts = q ? PRODUCTS.filter((p) => p.name[lang].toLowerCase().includes(q)) : PRODUCTS;

  // Когда пришёл ответ, ошибка или началась загрузка — плавно прокручиваем к результату.
  useEffect(() => {
    if (loading || errorCode) resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loading, errorCode]);

  function addFromSearch() {
    const name = query.trim().toLowerCase().slice(0, 40);
    if (!name) return;
    const known = PRODUCTS.find((p) => p.name[lang].toLowerCase() === name);
    if (known) {
      if (!prefs.products.includes(known.key)) update({ products: [...prefs.products, known.key] });
    } else if (!prefs.custom.some((c) => c.name === name)) {
      update({ custom: [...prefs.custom, { name, on: true }] });
    } else {
      update({ custom: prefs.custom.map((c) => (c.name === name ? { ...c, on: true } : c)) });
    }
    setQuery("");
  }

  function reset() {
    update({ products: [], custom: [] });
    setRecipes(NO_RECIPES);
    setErrorCode("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Запрос к нашему серверу со всеми выбранными настройками. extra — добавки для «Другой вариант».
  function askServer(extra: Record<string, unknown> = {}) {
    return fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        products: chosenNames,
        lang,
        cuisine: prefs.cuisine,
        time: prefs.time,
        servings: prefs.servings,
        exclude: prefs.exclude,
        level: prefs.level,
        diet: prefs.diet,
        ...extra,
      }),
      // Страховка: дольше 70 секунд не ждём.
      signal: AbortSignal.timeout(70_000),
    });
  }

  // Заменяем один рецепт на новый, два других остаются на месте.
  async function replaceOne(index: number) {
    if (loading || replacingIndex !== null) return;
    setReplacingIndex(index);
    setReplaceError(null);
    try {
      const res = await askServer({ count: 1, avoid: recipes.map((r) => r.title) });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.recipes) || data.recipes.length === 0) {
        setReplaceError({ index, code: data.code || "failed" });
        return;
      }
      const fresh: Recipe = { ...data.recipes[0], servings: prefs.servings };
      setRecipes((prev) => prev.map((r, i) => (i === index ? fresh : r)));
      setOpenIndex(index);
    } catch (e) {
      setReplaceError({ index, code: e instanceof DOMException && e.name === "TimeoutError" ? "timeout" : "network" });
    } finally {
      setReplacingIndex(null);
    }
  }

  async function generate() {
    if (!canSubmit) return;
    setLoading(true);
    setErrorCode("");
    setReplaceError(null);
    setRecipes(NO_RECIPES);
    setOpenIndex(null);
    try {
      const res = await askServer();
      const data = await res.json();
      if (!res.ok) {
        setErrorCode(data.code || "failed");
        return;
      }
      // Запоминаем число порций в самом рецепте — пригодится для «Поделиться» и избранного.
      setRecipes((data.recipes as Recipe[]).map((r) => ({ ...r, servings: prefs.servings })));
      setOpenIndex(0);
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setErrorCode(e instanceof DOMException && e.name === "TimeoutError" ? "timeout" : "network");
    } finally {
      setLoading(false);
    }
  }

  const hint =
    chosenNames.length === 0
      ? t.pickTwo
      : missing > 0
        ? `${chosenNames.join(", ")} · ${t.needMore(missing)}`
        : `${t.chosen(chosenNames.length)} · ${chosenNames.join(", ")}`;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-40 pt-8 sm:px-6">
      <TopBar backHref="/" />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">{t.pageTitle}</h1>
      <p className="mt-2 text-muted">{t.pageHint}</p>

      {/* 1. Продукты + поиск */}
      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <SectionTitle>{t.products}</SectionTitle>
          {chosenNames.length > 0 && (
            <button type="button" onClick={reset} className="text-sm text-muted underline underline-offset-4 hover:text-foreground">
              {t.reset}
            </button>
          )}
        </div>
        <form
          className="mt-3 flex gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            addFromSearch();
          }}
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={40}
            enterKeyHint="done"
            aria-label={t.search}
            placeholder={t.search}
            className="min-w-0 flex-1 rounded-full border border-line px-4 py-2.5 text-base outline-none focus:border-foreground"
          />
          <button
            type="submit"
            disabled={!q}
            className="rounded-full border border-foreground px-4 py-2.5 text-base transition hover:bg-foreground hover:text-background disabled:border-line disabled:text-muted disabled:hover:bg-transparent"
          >
            {t.add}
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2.5">
          {visibleProducts.map((p) => {
            const active = prefs.products.includes(p.key);
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => update({ products: toggleIn(prefs.products, p.key) })}
                aria-pressed={active}
                className={chip(active, true)}
              >
                <span aria-hidden className="mr-1.5">{p.icon}</span>
                {p.name[lang]}
              </button>
            );
          })}
          {prefs.custom
            .filter((c) => !q || c.name.includes(q))
            .map((c) => (
              <span
                key={c.name}
                className={`inline-flex items-center rounded-full border transition ${
                  c.on ? "border-accent bg-accent text-white" : "border-line"
                }`}
              >
                <button
                  type="button"
                  onClick={() => update({ custom: prefs.custom.map((x) => (x.name === c.name ? { ...x, on: !x.on } : x)) })}
                  aria-pressed={c.on}
                  className="py-2.5 pl-4 pr-1 text-base"
                >
                  {c.name}
                </button>
                <button
                  type="button"
                  onClick={() => update({ custom: prefs.custom.filter((x) => x.name !== c.name) })}
                  aria-label={`${t.remove}: ${c.name}`}
                  className="px-3 py-2.5 text-base opacity-70 hover:opacity-100"
                >
                  ×
                </button>
              </span>
            ))}
        </div>
        {q && visibleProducts.length === 0 && <p className="mt-3 text-sm text-muted">{t.nothingFound}</p>}
      </section>

      {/* 2. Кухня */}
      <section className="mt-8">
        <SectionTitle>{t.cuisine}</SectionTitle>
        <div className="mt-3 flex flex-wrap gap-2.5">
          {CUISINES.map((c) => (
            <button key={c.key} type="button" onClick={() => update({ cuisine: c.key })} aria-pressed={prefs.cuisine === c.key} className={chip(prefs.cuisine === c.key)}>
              {c.name[lang]}
            </button>
          ))}
        </div>
      </section>

      {/* 2б. Калорийность: насколько диетическим должно быть блюдо */}
      <section className="mt-8">
        <SectionTitle>{t.diet}</SectionTitle>
        <div className="mt-3 flex flex-wrap gap-2.5">
          {DIETS.map((d) => (
            <button key={d.key} type="button" onClick={() => update({ diet: d.key })} aria-pressed={prefs.diet === d.key} className={chip(prefs.diet === d.key)}>
              {d.icon && <span aria-hidden className="mr-1.5">{d.icon}</span>}
              {d.name[lang]}
              {d.maxKcal !== null && <span className="ml-1.5 opacity-70">· {t.upToKcal(d.maxKcal)}</span>}
            </button>
          ))}
        </div>
      </section>

      {/* 3. Ограничения (можно несколько) и сложность */}
      <section className="mt-8 grid gap-8 sm:grid-cols-2">
        <div>
          <SectionTitle>{t.without}</SectionTitle>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {EXCLUDES.map((x) => {
              const active = prefs.exclude.includes(x.key);
              return (
                <button key={x.key} type="button" onClick={() => update({ exclude: toggleIn(prefs.exclude, x.key) })} aria-pressed={active} className={chip(active)}>
                  {active && "✓ "}
                  {x.name[lang]}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <SectionTitle>{t.level}</SectionTitle>
          <div className="mt-3 flex gap-2.5">
            {LEVELS.map((l) => (
              <button key={l.key} type="button" onClick={() => update({ level: l.key })} aria-pressed={prefs.level === l.key} className={`flex-1 whitespace-nowrap px-2 ${chip(prefs.level === l.key)}`}>
                {l.name[lang]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Время и порции */}
      <section className="mt-8 grid gap-8 sm:grid-cols-2">
        <div>
          <SectionTitle>{t.time}</SectionTitle>
          <div className="mt-3 flex gap-2.5">
            {TIMES.map((m) => (
              <button key={m} type="button" onClick={() => update({ time: m })} aria-pressed={prefs.time === m} className={`flex-1 whitespace-nowrap ${chip(prefs.time === m)}`}>
                {m} {t.min}
              </button>
            ))}
          </div>
        </div>
        <div>
          <SectionTitle>{t.servings}</SectionTitle>
          <div className="mt-3 flex gap-2">
            {SERVINGS.map((n) => (
              <button key={n} type="button" onClick={() => update({ servings: n })} aria-pressed={prefs.servings === n} className={`flex-1 px-0 ${chip(prefs.servings === n)}`}>
                {n}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Результат */}
      <div ref={resultsRef} className="scroll-mt-6">
        {errorCode && (
          <div role="alert" className="mt-10 rounded-2xl border border-accent p-5">
            <p className="text-accent">{t.errors[errorCode] ?? t.errors.failed}</p>
            <button type="button" onClick={generate} disabled={!canSubmit} className="mt-3 text-sm font-medium underline underline-offset-4 disabled:text-muted">
              {t.retry}
            </button>
          </div>
        )}

        {loading && (
          <div className="mt-10" aria-live="polite">
            <p className="text-muted">{t.waitHint}</p>
            <div className="mt-4 space-y-4" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-line/60" />
              ))}
            </div>
          </div>
        )}

        {recipes.length > 0 && !loading && (
          <section className="mt-10 space-y-4" aria-live="polite">
            <SectionTitle>
              {t.results}
              {recipes[0].servings && ` · ${t.portions(recipes[0].servings)}`}
            </SectionTitle>
            {recipes.map((r, index) => (
              <RecipeCard
                key={`${index}-${r.title}`}
                recipe={r}
                t={t}
                open={openIndex === index}
                onToggle={() => setOpenIndex(openIndex === index ? null : index)}
                onReplace={() => replaceOne(index)}
                replacing={replacingIndex === index}
                replaceError={replaceError?.index === index ? (t.errors[replaceError.code] ?? t.errors.failed) : ""}
              />
            ))}
          </section>
        )}
      </div>

      {/* Нижняя панель: всегда под рукой, видно, что выбрано */}
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
          <p className="min-w-0 truncate text-center text-sm text-muted sm:flex-1 sm:text-left" aria-live="polite">
            {hint}
          </p>
          <button
            type="button"
            onClick={generate}
            disabled={!canSubmit}
            className="w-full shrink-0 rounded-full bg-foreground px-6 py-3.5 text-base font-medium text-background transition hover:bg-accent disabled:cursor-not-allowed disabled:bg-line disabled:text-muted sm:w-auto"
          >
            {loading ? t.thinking : recipes.length > 0 ? t.more : t.generate}
          </button>
        </div>
      </div>
    </main>
  );
}
