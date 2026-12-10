// Всё про рецепт: тип данных, текст для копирования, ссылка «поделиться», поиск минут в шаге.
import type { Dict } from "./i18n";

export type Recipe = {
  title: string;
  timeMinutes: number;
  difficulty: string;
  ingredients: string[];
  toBuy?: string[];
  nutrition?: { kcal: number; protein: number; fat: number; carbs: number };
  steps: string[];
  servings?: number;
};

/** Уникальный ключ рецепта — чтобы понимать, есть ли он в избранном. */
export function recipeId(r: Recipe) {
  return `${r.title}|${r.ingredients.join(",")}`;
}

/** Рецепт обычным текстом — для копирования и отправки в мессенджер. */
export function recipeToText(r: Recipe, t: Dict) {
  return [
    r.title,
    `${r.timeMinutes} ${t.min} · ${r.difficulty}${r.servings ? ` · ${t.portions(r.servings)}` : ""}`,
    "",
    `${t.ingredients}:`,
    ...r.ingredients.map((i) => `• ${i}`),
    "",
    `${t.steps}:`,
    ...r.steps.map((s, i) => `${i + 1}. ${s}`),
  ].join("\n");
}

// Рецепт целиком упаковывается в ссылку после «#». Сервер и база данных не нужны:
// всё, что после «#», браузер не отправляет на сервер.
function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(data: string) {
  const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function recipeShareUrl(r: Recipe) {
  return `${window.location.origin}/recipe#${toBase64Url(JSON.stringify(r))}`;
}

export function recipeFromHash(hash: string): Recipe | null {
  try {
    const r = JSON.parse(fromBase64Url(hash.replace(/^#/, "")));
    if (typeof r?.title === "string" && Array.isArray(r.ingredients) && Array.isArray(r.steps)) {
      return r as Recipe;
    }
  } catch {
    // Ссылка повреждена.
  }
  return null;
}

/**
 * Ищет в тексте шага время: «варить 20 минут», «18–20 мин», «10 minutes».
 * Возвращает минуты (берём большее число из диапазона) или null.
 */
export function stepMinutes(step: string): number | null {
  const match = step.match(/(\d+)(?:\s*[–-]\s*(\d+))?\s*(?:мин|min|минут)/i);
  if (!match) return null;
  const minutes = Math.max(Number(match[1]), Number(match[2] ?? 0));
  return minutes > 0 && minutes <= 240 ? minutes : null;
}
