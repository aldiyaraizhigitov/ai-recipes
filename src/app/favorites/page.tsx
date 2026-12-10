"use client";

// Страница /favorites — сохранённые рецепты. Хранятся в этом браузере.
import Link from "next/link";
import { useState } from "react";
import { RecipeCard } from "@/components/RecipeCard";
import { TopBar } from "@/components/TopBar";
import { recipeId, type Recipe } from "@/lib/recipe";
import { useLang, usePersistent } from "@/lib/store";

const NO_FAVORITES: Recipe[] = [];

export default function FavoritesPage() {
  const { t } = useLang();
  const [favorites] = usePersistent("favorites", NO_FAVORITES);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-6">
      <TopBar backHref="/app" />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">★ {t.favorites}</h1>

      {favorites.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line p-8 text-center">
          <p className="text-muted">{t.favoritesEmpty}</p>
          <Link
            href="/app"
            className="mt-6 inline-flex rounded-full bg-foreground px-6 py-3 font-medium text-background transition hover:bg-accent"
          >
            {t.toApp}
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {favorites.map((r) => {
            const id = recipeId(r);
            return (
              <RecipeCard key={id} recipe={r} t={t} open={openId === id} onToggle={() => setOpenId(openId === id ? null : id)} />
            );
          })}
        </div>
      )}
    </main>
  );
}
