"use client";

// Страница /recipe#… — рецепт, которым поделился друг.
// Весь рецепт лежит в ссылке после «#», поэтому база данных не нужна.
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { RecipeCard } from "@/components/RecipeCard";
import { TopBar } from "@/components/TopBar";
import { recipeFromHash } from "@/lib/recipe";
import { useLang } from "@/lib/store";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export default function SharedRecipePage() {
  const { t } = useLang();
  // null — пока страница не открылась в браузере (на сервере ссылки ещё не видно).
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => null);
  const recipe = useMemo(() => (hash ? recipeFromHash(hash) : null), [hash]);
  const [open, setOpen] = useState(true);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-6">
      <TopBar backHref="/app" />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">{t.sharedTitle}</h1>

      {hash !== null && !recipe && (
        <p role="alert" className="mt-8 rounded-2xl border border-accent p-5 text-accent">
          {t.badLink}
        </p>
      )}
      {recipe && (
        <div className="mt-8">
          <RecipeCard recipe={recipe} t={t} open={open} onToggle={() => setOpen(!open)} />
        </div>
      )}

      <Link href="/app" className="mt-10 inline-flex rounded-full border border-foreground px-6 py-3 font-medium transition hover:bg-foreground hover:text-background">
        {t.toApp}
      </Link>
    </main>
  );
}
