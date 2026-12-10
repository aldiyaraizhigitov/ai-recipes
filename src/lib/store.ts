"use client";

// Маленькое хранилище в браузере (localStorage): язык, избранное, последний выбор.
// Данные живут только на этом устройстве, на сервер не уходят.
import { useCallback, useSyncExternalStore } from "react";
import { DICTS, type Lang } from "./i18n";

const listeners = new Set<() => void>();
const cache = new Map<string, unknown>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Если открыто несколько вкладок — синхронизируем их.
  const onStorage = (e: StorageEvent) => {
    if (e.key) cache.delete(e.key);
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T;
  let value = fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) value = JSON.parse(raw) as T;
  } catch {
    // Повреждённые данные — просто используем значение по умолчанию.
  }
  cache.set(key, value);
  return value;
}

/**
 * Как useState, но значение сохраняется в браузере и не пропадает после перезагрузки.
 * Важно: fallback должен быть постоянным (объявлен вне компонента).
 */
export function usePersistent<T>(key: string, fallback: T) {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key, fallback),
    () => fallback,
  );

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = read(key, fallback);
      const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      cache.set(key, resolved);
      try {
        window.localStorage.setItem(key, JSON.stringify(resolved));
      } catch {
        // Нет места или приватный режим — работаем без сохранения.
      }
      listeners.forEach((l) => l());
    },
    [key, fallback],
  );

  return [value, setValue] as const;
}

const DEFAULT_LANG: Lang = "ru";

/** Текущий язык интерфейса и словарь с текстами. */
export function useLang() {
  const [lang, setLang] = usePersistent<Lang>("lang", DEFAULT_LANG);
  const safe = DICTS[lang] ? lang : DEFAULT_LANG;
  return { lang: safe, setLang, t: DICTS[safe] };
}
