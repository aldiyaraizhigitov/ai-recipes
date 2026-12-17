"use client";

// Карточка рецепта: заголовок, КБЖУ, что докупить, ингредиенты, шаги с таймерами
// и кнопки «В избранное», «Готовлю», «Поделиться», «Скопировать».
import { useState } from "react";
import { dietOf, type Dict } from "@/lib/i18n";
import { recipeId, recipeShareUrl, recipeToText, stepMinutes, type Recipe } from "@/lib/recipe";
import { useLang, usePersistent } from "@/lib/store";
import { CookMode } from "./CookMode";
import { StepTimer } from "./StepTimer";

const NO_FAVORITES: Recipe[] = [];

export function RecipeCard({
  recipe,
  t,
  open,
  onToggle,
  onReplace,
  replacing = false,
  replaceError = "",
}: {
  recipe: Recipe;
  t: Dict;
  open: boolean;
  onToggle: () => void;
  // «Другой вариант»: есть только на странице подбора, в избранном и по ссылке кнопки нет.
  onReplace?: () => void;
  replacing?: boolean;
  replaceError?: string;
}) {
  const [favorites, setFavorites] = usePersistent("favorites", NO_FAVORITES);
  const [notice, setNotice] = useState("");
  const [cooking, setCooking] = useState(false);
  const id = recipeId(recipe);
  const isSaved = favorites.some((f) => recipeId(f) === id);

  function flash(text: string) {
    setNotice(text);
    setTimeout(() => setNotice(""), 2000);
  }

  function toggleSaved() {
    setFavorites((prev) =>
      prev.some((f) => recipeId(f) === id) ? prev.filter((f) => recipeId(f) !== id) : [recipe, ...prev],
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(recipeToText(recipe, t));
      flash(t.copied);
    } catch {
      // Браузер не дал доступ к буферу обмена.
    }
  }

  async function share() {
    const url = recipeShareUrl(recipe);
    if (navigator.share) {
      try {
        await navigator.share({ title: recipe.title, url });
        return;
      } catch {
        // Пользователь закрыл окно «Поделиться» — пробуем просто скопировать ссылку.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash(t.linkCopied);
    } catch {
      // Нет доступа к буферу обмена.
    }
  }

  const n = recipe.nutrition;
  const { lang } = useLang();
  const diet = dietOf(n?.kcal); // уровень диетичности по калориям порции
  const action = "rounded-full border border-line px-4 py-2 text-sm transition hover:border-foreground";

  return (
    <article aria-busy={replacing} className={`rounded-2xl border border-line transition ${replacing ? "animate-pulse opacity-60" : ""}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start justify-between gap-4 p-5 text-left sm:p-6"
      >
        <span>
          <span className="block text-lg font-semibold sm:text-xl">
            {isSaved && <span className="mr-1 text-accent">★</span>}
            {recipe.title}
          </span>
          <span className="mt-1 block text-sm text-muted">
            ⏱ {recipe.timeMinutes} {t.min} · {recipe.difficulty}
            {n && ` · ${n.kcal} ${t.kcal}`}
            {diet && (
              <span className="ml-2 inline-block rounded-full bg-line/60 px-2 py-0.5 text-xs text-foreground">
                {diet.icon} {diet.name[lang]}
              </span>
            )}
          </span>
        </span>
        <span aria-hidden className={`mt-1 text-muted transition-transform ${open ? "rotate-180" : ""}`}>
          ⌄
        </span>
      </button>

      {open && (
        <div className="border-t border-line px-5 pb-5 sm:px-6 sm:pb-6">
          {/* Быстрые факты: КБЖУ и что докупить */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {n && (
              <div className="rounded-xl bg-line/40 px-4 py-3 text-sm">
                <span className="font-semibold">{n.kcal} {t.kcal}</span>{" "}
                <span className="text-muted">{t.perServing}</span>
                <span className="mt-0.5 block text-muted">{t.macros(n.protein, n.fat, n.carbs)}</span>
              </div>
            )}
            {recipe.toBuy && (
              <div className="rounded-xl bg-line/40 px-4 py-3 text-sm">
                {recipe.toBuy.length === 0 ? (
                  <span className="font-semibold">✓ {t.allAtHome}</span>
                ) : (
                  <>
                    <span className="font-semibold">🛒 {t.toBuy}:</span>{" "}
                    <span className="text-muted">{recipe.toBuy.join(", ")}</span>
                  </>
                )}
              </div>
            )}
          </div>

          <h3 className="mt-6 text-sm font-medium uppercase tracking-widest text-muted">{t.ingredients}</h3>
          <ul className="mt-2 list-inside list-disc space-y-1">
            {recipe.ingredients.map((ing) => (
              <li key={ing}>{ing}</li>
            ))}
          </ul>

          <h3 className="mt-6 text-sm font-medium uppercase tracking-widest text-muted">{t.steps}</h3>
          <ol className="mt-2 space-y-3">
            {recipe.steps.map((s, i) => {
              const minutes = stepMinutes(s);
              return (
                <li key={i} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs text-background">
                    {i + 1}
                  </span>
                  <span>
                    {s}
                    {minutes && (
                      <span className="mt-2 block">
                        <StepTimer minutes={minutes} t={t} />
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCooking(true)}
              className="rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background transition hover:bg-accent"
            >
              👩‍🍳 {t.cook}
            </button>
            <button type="button" onClick={toggleSaved} aria-pressed={isSaved} className={`${action} ${isSaved ? "border-accent text-accent" : ""}`}>
              {isSaved ? t.saved : t.save}
            </button>
            <button type="button" onClick={share} className={action}>
              ↗ {t.share}
            </button>
            <button type="button" onClick={copy} className={action}>
              {t.copy}
            </button>
            {onReplace && (
              <button type="button" onClick={onReplace} disabled={replacing} className={`${action} disabled:text-muted`}>
                {replacing ? t.replacing : t.anotherOne}
              </button>
            )}
            <span className="text-sm text-muted" aria-live="polite">
              {notice}
            </span>
          </div>
          {replaceError && (
            <p role="alert" className="mt-3 text-sm text-accent">
              {replaceError}
            </p>
          )}
        </div>
      )}

      {cooking && <CookMode recipe={recipe} t={t} onClose={() => setCooking(false)} />}
    </article>
  );
}
