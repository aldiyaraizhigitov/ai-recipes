"use client";

// Таймер для шага рецепта: «варить 20 минут» → кнопка «⏱ Таймер 20 мин».
import { useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n";

// Короткий звук и вибрация, когда время вышло.
function notify() {
  try {
    navigator.vibrate?.([300, 150, 300]);
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.2, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.3);
    });
  } catch {
    // Звук недоступен — ничего страшного, текст «Время вышло» всё равно появится.
  }
}

function format(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function StepTimer({ minutes, t, big = false }: { minutes: number; t: Dict; big?: boolean }) {
  const [endAt, setEndAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (endAt === null) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= endAt) {
        clearInterval(id);
        setEndAt(null);
        setDone(true);
        notify();
      }
    }, 250);
    return () => clearInterval(id);
  }, [endAt]);

  function start() {
    const current = Date.now();
    setDone(false);
    setPausedLeft(null);
    setNow(current);
    setEndAt(current + minutes * 60_000);
  }
  function pause() {
    if (endAt === null) return;
    setPausedLeft(endAt - Date.now());
    setEndAt(null);
  }
  function resume() {
    if (pausedLeft === null) return;
    const current = Date.now();
    setNow(current);
    setEndAt(current + pausedLeft);
    setPausedLeft(null);
  }

  const size = big ? "px-5 py-3 text-lg" : "px-3 py-1.5 text-sm";
  const base = `inline-flex items-center gap-2 rounded-full border transition ${size}`;

  if (done) {
    return (
      <button type="button" onClick={start} className={`${base} animate-pulse border-accent bg-accent text-white`}>
        {t.timerDone}
      </button>
    );
  }
  if (endAt !== null || pausedLeft !== null) {
    const left = endAt !== null ? endAt - now : (pausedLeft ?? 0);
    return (
      <span className={`${base} border-foreground`} role="timer" aria-live="off">
        <span className="font-mono tabular-nums">{format(left)}</span>
        <button
          type="button"
          onClick={endAt !== null ? pause : resume}
          className="font-medium underline underline-offset-4"
        >
          {endAt !== null ? t.pause : t.resume}
        </button>
      </span>
    );
  }
  return (
    <button type="button" onClick={start} className={`${base} border-line hover:border-foreground`}>
      {t.timer(minutes)}
    </button>
  );
}
