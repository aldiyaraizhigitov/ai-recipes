"use client";

// Верхняя строка: «назад», ссылка на избранное и переключатель языка.
import Link from "next/link";
import { useEffect } from "react";
import { LANGS } from "@/lib/i18n";
import type { Recipe } from "@/lib/recipe";
import { useLang, usePersistent } from "@/lib/store";

const NO_FAVORITES: Recipe[] = [];

export function TopBar({ backHref }: { backHref?: string }) {
  const { lang, setLang, t } = useLang();
  const [favorites] = usePersistent("favorites", NO_FAVORITES);

  // Сообщаем браузеру язык страницы (для озвучки и перевода).
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      {backHref ? (
        <Link href={backHref} className="text-muted hover:text-foreground">
          {t.back}
        </Link>
      ) : (
        <span className="font-medium uppercase tracking-widest text-accent">{t.brand}</span>
      )}
      <div className="flex items-center gap-4">
        <Link href="/favorites" className="text-muted hover:text-foreground">
          ★ {t.favorites}
          {favorites.length > 0 && <span className="ml-1 text-foreground">{favorites.length}</span>}
        </Link>
        <div className="flex rounded-full border border-line p-0.5" role="group" aria-label="Язык / Тіл / Language">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              aria-pressed={lang === l.code}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                lang === l.code ? "bg-foreground text-background" : "text-muted hover:text-foreground"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
