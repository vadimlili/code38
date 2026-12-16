// Анонси нових статей CODE38 у Telegram-канал.
// Запускається GitHub Actions (.github/workflows/telegram-announce.yml).
//
// Логіка:
//   1. Читає каталог assets/articles.js.
//   2. Бере статті, яких ще немає в assets/announced.json.
//   3. Чекає, поки сторінка статті з'явиться на сайті (до 10 хв).
//   4. Публікує в канал картинку-превʼю, заголовок, опис і кнопку «Читати».
//   5. Дописує id статті в assets/announced.json.
//
// Змінні середовища (секрети репозиторію):
//   TELEGRAM_BOT_TOKEN  — токен бота від @BotFather (обовʼязково)
//   TELEGRAM_CHAT_ID    — канал для українських статей, напр. @code38ua (обовʼязково)
//   TELEGRAM_CHAT_ID_EN — канал для англійських статей (необовʼязково;
//                         якщо не задано, англійські статті пропускаються)
//   ONLY_ID             — опубліковати конкретну статтю за id, навіть якщо її вже анонсували
//   DRY_RUN=1           — нічого не надсилати, лише показати, що було б опубліковано

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const STATE = path.join(ROOT, "assets", "announced.json");
const env = process.env;
const DRY = env.DRY_RUN === "1";

// --- каталог -------------------------------------------------------------
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "assets", "articles.js"), "utf8"), sandbox);
const { SITE_URL, ARTICLES, TOPICS } = sandbox.window;
const SITE = SITE_URL.replace(/\/?$/, "/");
const topicName = (id, lang) => {
  const t = (TOPICS || []).find((x) => x.id === id);
  return t ? (lang === "en" ? t.name_en || t.name : t.name) : "";
};

const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : { announced: [] };
const done = new Set(state.announced);

let queue = env.ONLY_ID
  ? ARTICLES.filter((a) => a.id === env.ONLY_ID)
  : ARTICLES.filter((a) => !done.has(a.id));
// старіші спершу, щоб у каналі зберігався хронологічний порядок
queue.sort((a, b) => String(a.date).localeCompare(String(b.date)));

if (env.ONLY_ID && !queue.length) {
  console.error(`Статтю з id "${env.ONLY_ID}" не знайдено в каталозі.`);
  process.exit(1);
}
if (!queue.length) {
  console.log("Нових статей немає.");
  process.exit(0);
}

// --- допоміжне -----------------------------------------------------------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tag = (s) => "#" + String(s).replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitLive(url, minutes = 10) {
  const until = Date.now() + minutes * 60_000;
  while (Date.now() < until) {
    try {
      const r = await fetch(url, { method: "HEAD", redirect: "follow" });
      if (r.ok) return true;
    } catch {}
    await sleep(20_000);
  }
  return false;
}

function caption(a) {
  const en = a.lang === "en";
  const tags = [a.topic && tag(topicName(a.topic, a.lang)), ...(a.tags || []).slice(0, 4).map(tag)]
    .filter(Boolean)
    .join(" ");
  const meta = en ? `⏱ ${a.read} min read` : `⏱ ${a.read} хв читання`;
  let text =
    `<b>${esc(a.title)}</b>\n\n` +
    `${esc(a.excerpt)}\n\n` +
    `${meta} · vadim.li\n` +
    (tags ? `\n${esc(tags)}` : "");
  if (text.length > 1000) text = text.slice(0, 997) + "…"; // ліміт підпису до фото — 1024
  return text;
}

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}

// --- публікація ----------------------------------------------------------
if (!DRY && (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID)) {
  console.error("Не задано TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID у секретах репозиторію.");
  process.exit(1);
}

let failed = 0;
for (const a of queue) {
  const chat = a.lang === "en" ? env.TELEGRAM_CHAT_ID_EN : env.TELEGRAM_CHAT_ID;
  if (!chat && !DRY) {
    console.log(`Пропускаю ${a.id}: для мови "${a.lang}" канал не задано.`);
    done.add(a.id); // щоб не опублікувати всі старі статті, коли канал додадуть пізніше
    continue;
  }
  const url = SITE + a.file;
  const photo = `${SITE}assets/og/${a.id}.jpg`;
  const button = a.lang === "en" ? "Read the article →" : "Читати статтю →";

  if (DRY) {
    console.log(`--- ${a.id} → ${chat || "(канал не задано)"}\n${caption(a)}\n[${button}] ${url}\n`);
    continue;
  }
  if (!(await waitLive(url))) {
    console.error(`Сторінка ${url} не відкрилася за 10 хв — пропускаю, спробую при наступному запуску.`);
    failed++;
    continue;
  }
  const markup = { inline_keyboard: [[{ text: button, url }]] };
  try {
    await tg("sendPhoto", { chat_id: chat, photo, caption: caption(a), parse_mode: "HTML", reply_markup: markup });
  } catch (e) {
    // якщо Telegram не зміг забрати картинку — публікуємо текстом із превʼю посилання
    console.warn(`Фото не вдалося (${e.message}), надсилаю текстом.`);
    await tg("sendMessage", {
      chat_id: chat,
      text: caption(a),
      parse_mode: "HTML",
      reply_markup: markup,
      link_preview_options: { url, prefer_large_media: true },
    });
  }
  console.log(`Опубліковано: ${a.id} → ${chat}`);
  done.add(a.id);
  await sleep(3000);
}

if (!DRY) {
  state.announced = [...done].sort();
  fs.writeFileSync(STATE, JSON.stringify(state, null, 2) + "\n");
}
process.exit(failed ? 1 : 0);
