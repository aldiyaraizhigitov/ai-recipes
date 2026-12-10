"use client";

// Режим «Готовлю»: шаги по одному на весь экран, крупный шрифт,
// экран телефона не гаснет, таймер прямо в шаге.
import { useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n";
import { stepMinutes, type Recipe } from "@/lib/recipe";
import { StepTimer } from "./StepTimer";

export function CookMode({ recipe, t, onClose }: { recipe: Recipe; t: Dict; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const total = recipe.steps.length;
  const step = recipe.steps[index];

  // Не даём экрану погаснуть и прячем прокрутку страницы под режимом.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      lock?.release().catch(() => {});
      document.body.style.overflow = overflow;
    };
  }, []);

  // Управление с клавиатуры: ← → и Esc.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIndex((i) => Math.min(total - 1, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, total]);

  return (
    <div role="dialog" aria-modal="true" aria-label={recipe.title} className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-4 px-5 pt-5">
        <p className="truncate text-sm text-muted">{recipe.title}</p>
        <button type="button" onClick={onClose} className="shrink-0 rounded-full border border-line px-4 py-2 text-sm hover:border-foreground">
          ✕ {t.close}
        </button>
      </div>

      {/* Полоска прогресса */}
      <div className="mx-auto mt-4 flex w-full max-w-2xl gap-1 px-5" aria-hidden>
        {recipe.steps.map((_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= index || finished ? "bg-accent" : "bg-line"}`} />
        ))}
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5">
        {finished ? (
          <div className="text-center">
            <p className="text-6xl">🍽️</p>
            <p className="mt-6 text-3xl font-semibold">{t.bonAppetit}</p>
          </div>
        ) : (
          <>
            <p className="text-sm font-medium uppercase tracking-widest text-muted">{t.stepOf(index + 1, total)}</p>
            <p className="mt-4 text-2xl leading-snug sm:text-3xl" aria-live="polite">
              {step}
            </p>
            {/* Таймеры всех шагов живут одновременно: можно перейти к следующему шагу,
                а курица продолжит жариться по таймеру. Показываем только текущий. */}
            {recipe.steps.map((s, i) => {
              const m = stepMinutes(s);
              return m ? (
                <div key={i} className={i === index ? "mt-8" : "hidden"}>
                  <StepTimer minutes={m} t={t} big />
                </div>
              ) : null;
            })}
          </>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-2xl gap-3 px-5 pb-8">
        {finished ? (
          <button type="button" onClick={onClose} className="flex-1 rounded-full bg-foreground py-4 text-lg font-medium text-background">
            {t.close}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
              className="flex-1 rounded-full border border-line py-4 text-lg disabled:text-muted"
            >
              {t.prev}
            </button>
            <button
              type="button"
              onClick={() => (index === total - 1 ? setFinished(true) : setIndex(index + 1))}
              className="flex-[2] rounded-full bg-foreground py-4 text-lg font-medium text-background transition hover:bg-accent"
            >
              {index === total - 1 ? t.done : t.next}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
