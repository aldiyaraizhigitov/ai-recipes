// Серверный маршрут /api/generate — это «кухня» (backend).
// Здесь и только здесь используется секретный ключ GEMINI_API_KEY.
// Браузер пользователя ключа никогда не видит.
import { ApiError, GoogleGenAI } from "@google/genai";

// Какие модели пробовать по очереди. Можно переопределить в .env.local
// строкой GEMINI_MODEL=название-модели (актуальные названия: ai.google.dev).
const MODEL_CANDIDATES = [
  process.env.GEMINI_MODEL,
  // Порядок важен: пользователь ждёт ответа на экране.
  // Lite отвечает за ~1 с, а если перегружен — отказывает мгновенно (503).
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemini-3.5-flash",
  "gemini-3.8-flash",
].filter((m): m is string => Boolean(m));

// Значения, которые принимаем от браузера. Всё остальное игнорируем —
// так в промпт не попадёт ничего лишнего.
const LANGUAGES: Record<string, string> = {
  ru: "русском",
  kk: "казахском (қазақ тілі)",
  en: "английском",
};
const CUISINES: Record<string, string> = {
  any: "любая",
  kazakh: "казахская",
  russian: "русская",
  italian: "итальянская",
  asian: "азиатская",
  georgian: "грузинская",
};
const EXCLUDE: Record<string, string> = {
  meat: "без мяса, птицы и рыбы (вегетарианские)",
  dairy: "без молока и молочных продуктов",
  gluten: "без глютена (без пшеницы, макарон, хлеба, муки)",
  halal: "халал: без свинины и алкоголя",
};
const LEVELS: Record<string, string> = {
  easy: "Рецепты максимально простые: минимум шагов и посуды.",
  normal: "",
  wow: "Рецепты интересные и праздничные, можно чуть сложнее, чтобы удивить гостей.",
};
// Уровни диетичности: предел калорий на 1 порцию (те же числа — в src/lib/i18n.ts, DIETS).
const DIETS: Record<string, { maxKcal: number; how: string }> = {
  light: { maxKcal: 500, how: "Блюда лёгкие: меньше масла и жирных соусов." },
  diet: {
    maxKcal: 350,
    how: "Блюда диетические: нежирный белок и овощи, готовь на пару, запекай, туши или вари; минимум масла, без жарки во фритюре.",
  },
  strict: {
    maxKcal: 250,
    how: "Строгая диета: основа — овощи и нежирный белок, почти без масла, без сахара, мучного и жареного; порции умеренные.",
  },
};

// Форма ответа, которую мы просим у Gemini (JSON Schema).
const recipeSchema = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          timeMinutes: { type: "integer" },
          difficulty: { type: "string", description: "Одно слово: легко / средне / сложно на языке ответа" },
          ingredients: { type: "array", items: { type: "string" } },
          toBuy: {
            type: "array",
            items: { type: "string" },
            description: "Ингредиенты рецепта, которых нет в списке пользователя (кроме соли, перца, масла, воды, сахара, специй). Пустой массив, если всё есть.",
          },
          nutrition: {
            type: "object",
            description: "Примерная пищевая ценность одной порции",
            properties: {
              kcal: { type: "integer" },
              protein: { type: "integer" },
              fat: { type: "integer" },
              carbs: { type: "integer" },
            },
            required: ["kcal", "protein", "fat", "carbs"],
          },
          steps: { type: "array", items: { type: "string" } },
        },
        required: ["title", "timeMinutes", "difficulty", "ingredients", "toBuy", "nutrition", "steps"],
      },
    },
  },
  required: ["recipes"],
};

// Та же схема, но с нужным числом рецептов (3 обычно, 1 для «Другой вариант»).
function schemaFor(count: number) {
  const recipes = { ...recipeSchema.properties.recipes, minItems: count, maxItems: count };
  return { ...recipeSchema, properties: { recipes } };
}

function clean(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

// Gemini иногда пишет в «Докупить» то, что уже есть («куриная грудка», когда выбрана «курица»).
// Убираем такие строки: сравниваем по началу слова (3–4 буквы, «яйца» → «яйц» совпадёт с «яйцо»).
function notAtHome(toBuy: unknown, products: string[]): string[] {
  if (!Array.isArray(toBuy)) return [];
  const stems = products.map((p) => {
    const word = p.toLowerCase().split(/\s+/)[0];
    return word.slice(0, Math.max(3, Math.min(4, word.length - 1)));
  });
  return toBuy
    .filter((item): item is string => typeof item === "string")
    .filter((item) => {
      const words = item.toLowerCase().split(/[^\p{L}]+/u);
      return !stems.some((stem) => words.some((w) => w.startsWith(stem)));
    });
}

// Ответ с ошибкой: code — чтобы браузер показал текст на нужном языке.
function fail(code: string, error: string, status: number) {
  return Response.json({ code, error }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fail(
      "no_key",
      "Не найден ключ Gemini. Вставь его в файл .env.local после GEMINI_API_KEY= и перезапусти приложение.",
      500,
    );
  }

  // 1. Читаем и проверяем то, что прислал браузер.
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("bad_request", "Неверный запрос.", 400);
  }

  const products = Array.isArray(body.products)
    ? body.products.map((p) => clean(p, 40)).filter(Boolean).slice(0, 20)
    : [];
  const language = LANGUAGES[clean(body.lang, 5)] ?? LANGUAGES.ru;
  const cuisine = CUISINES[clean(body.cuisine, 20)] ?? CUISINES.any;
  const time = [15, 30, 60].includes(Number(body.time)) ? Number(body.time) : 30;
  const servings = Math.min(6, Math.max(1, Math.round(Number(body.servings) || 2)));
  const exclude = Array.isArray(body.exclude)
    ? body.exclude.map((e) => EXCLUDE[clean(e, 20)]).filter(Boolean)
    : [];
  const level = LEVELS[clean(body.level, 10)] ?? "";
  const diet = DIETS[clean(body.diet, 10)]; // undefined = «любая»
  // «Другой вариант»: просим 1 рецепт вместо 3 и не повторяем блюда, которые уже на экране.
  const count = body.count === 1 ? 1 : 3;
  const avoid = Array.isArray(body.avoid)
    ? body.avoid.map((a) => clean(a, 80)).filter(Boolean).slice(0, 10)
    : [];

  if (products.length < 2) {
    return fail("few_products", "Выбери хотя бы 2 продукта.", 400);
  }

  // 2. Собираем промпт для Gemini.
  const prompt = [
    `Ты — домашний повар. Придумай ровно ${count === 1 ? "1 рецепт" : "3 разных рецепта"}. Весь ответ — на ${language} языке.`,
    avoid.length > 0 ? `Не повторяй эти блюда, придумай что-то заметно другое: ${avoid.join("; ")}.` : "",
    `Продукты, которые есть: ${products.join(", ")}.`,
    `Кухня: ${cuisine}. Максимальное время готовки: ${time} минут. Порций: ${servings}.`,
    exclude.length > 0 ? `Ограничения (строго соблюдай): ${exclude.join("; ")}.` : "",
    level,
    diet
      ? `Калорийность (строго соблюдай): не больше ${diet.maxKcal} ккал на 1 порцию у КАЖДОГО рецепта. ${diet.how}`
      : "",
    "Количество ингредиентов рассчитай на это число порций. В ингредиентах указывай количество.",
    "Старайся использовать то, что есть. Если без продукта не обойтись — добавь его и укажи в toBuy.",
    "В toBuy — только то, чего НЕТ в списке продуктов. Продукт из списка в другой форме (курица = куриная грудка) — это не покупка.",
    "Шаги — короткие и понятные новичку. Если шаг занимает время, пиши его числом, например «варить 20 минут».",
    "Пищевую ценность (ккал, белки, жиры, углеводы в граммах) посчитай примерно на 1 порцию.",
  ]
    .filter(Boolean)
    .join("\n");

  // 3. Отправляем запрос в Gemini (пробуем модели по очереди).
  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown = null;
  let overloaded = false;
  let slow = false;
  // Пользователь не должен ждать вечно: на одну модель — до 20 секунд,
  // на всю попытку — до 55 секунд.
  const deadline = Date.now() + 55_000;

  for (const model of MODEL_CANDIDATES) {
    const timeLeft = Math.min(20_000, deadline - Date.now());
    if (timeLeft < 3_000) break;
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: schemaFor(count),
          abortSignal: AbortSignal.timeout(timeLeft),
        },
      });

      const data = JSON.parse(response.text ?? "{}");
      if (!Array.isArray(data.recipes) || data.recipes.length === 0) {
        throw new Error("Gemini вернул пустой ответ");
      }
      return Response.json({ recipes: data.recipes.slice(0, count).map((r: { toBuy?: unknown }) => ({ ...r, toBuy: notAtHome(r.toBuy, products) })), model });
    } catch (error) {
      lastError = error;
      console.warn(
        `Модель ${model} не ответила:`,
        error instanceof ApiError ? `код ${error.status}` : (error as Error)?.name,
      );
      if (error instanceof ApiError && [500, 503].includes(error.status)) overloaded = true;
      // 404 = такой модели нет, 500/503 = модель перегружена →
      // пробуем следующую модель. Иначе — выходим.
      if (error instanceof ApiError && [404, 500, 503].includes(error.status)) continue;
      // Не дождались ответа или оборвалась связь → тоже пробуем следующую модель.
      if (!(error instanceof ApiError)) {
        slow = true;
        continue;
      }
      break;
    }
  }

  // 4. Понятные ошибки вместо «что-то сломалось».
  console.error("Ошибка Gemini:", lastError instanceof Error ? lastError.message : lastError);
  if (lastError instanceof ApiError) {
    if (lastError.status === 400 || lastError.status === 403) {
      return fail("bad_key", "Gemini не принял ключ. Проверь GEMINI_API_KEY в .env.local.", 502);
    }
    if (lastError.status === 429) {
      return fail("rate_limit", "Слишком много запросов к бесплатному тарифу. Подожди минуту и попробуй снова.", 429);
    }
  }
  if (overloaded || slow) {
    return fail(
      "overloaded",
      "Gemini сейчас перегружен или долго не отвечает (это на стороне Google). Подожди 30 секунд и нажми «Попробовать снова».",
      503,
    );
  }
  return fail("failed", "Не получилось придумать рецепты. Попробуй ещё раз.", 502);
}
