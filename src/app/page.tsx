"use client";

// Главная страница (лендинг). Тексты берутся из словаря — есть RU / KZ / EN.
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { useLang } from "@/lib/store";

export default function Home() {
  const { t } = useLang();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 pb-20 pt-8">
      <TopBar />
      <div className="flex flex-1 flex-col justify-center pt-16">
        <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
          {t.heroTitle1}
          <br />
          {t.heroTitle2}
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted">{t.heroText}</p>

        <Link
          href="/app"
          className="mt-10 inline-flex w-fit items-center rounded-full bg-foreground px-8 py-4 text-lg font-medium text-background transition hover:bg-accent"
        >
          {t.tryIt}
        </Link>

        <ul className="mt-20 grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
          {t.benefits.map((b, i) => (
            <li key={b.title}>
              <span className="text-sm text-muted">0{i + 1}</span>
              <h2 className="mt-2 text-lg font-semibold">{b.title}</h2>
              <p className="mt-2 text-muted">{b.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
