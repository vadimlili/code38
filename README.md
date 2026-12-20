# vadim.li — сайт статей

Статичний сайт на Cloudflare Workers: без збирання, без фреймворків, без бази даних.

```
index.html              головна: рубрики, пошук, картки статей
about.html              про автора
404.html                сторінка помилки
CNAME.example           перейменуй у CNAME, коли підключатимеш домен
assets/
  articles.js           ← КАТАЛОГ: теми та список статей (редагуєш тільки його)
  site.css / site.js    стиль і логіка головної
  site-nav.js           верхня панель + «Читати далі» для сторінок статей
articles/
  geopolitics/  defense/  economy/  finance/  ideas/
```

## Як додати статтю (2 хвилини)

1. Поклади HTML-файл у потрібну папку, наприклад `articles/economy/pension-crisis.html`.
2. У самому файлі статті перед `</body>` встав два рядки:
   ```html
   <script src="../../assets/articles.js"></script>
   <script src="../../assets/site-nav.js"></script>
   ```
   Вони додадуть панель «← vadim.li / Рубрика» зверху та блок «Читати далі» внизу.
3. Відкрий `assets/articles.js` і додай (або виправ) блок:
   ```js
   {
     title: "Назва статті",
     file: "articles/economy/pension-crisis.html",
     topic: "economy",          // id з TOPICS
     tags: ["пенсії", "НБУ"],
     date: "2026-11-20",        // РРРР-ММ-ДД, по ній сортування
     lang: "uk",
     read: 14,                  // хвилин читання
     excerpt: "Один-два рядки анонсу.",
     featured: false            // true = золота рамка «ГОЛОВНЕ»
   },
   ```
   У каталозі вже є 5 чернеток (`draft: true`) для статей, які в тебе вже є. Перевір назву файлу, прибери `draft: true`, і стаття з'явиться на сайті.

Нова рубрика: додай рядок у `TOPICS` і створи папку в `articles/`.

## Публікація

Сайт живе в репозиторії `vadimlili/code38` і працює на Cloudflare Workers
(статичні файли + маленький скрипт `worker/index.js`). Після кожного коміту в `main`
Cloudflare Workers Builds сам викладає сайт за хвилину-дві. Pull request отримує
окрему адресу для попереднього перегляду.

Файли:

```
wrangler.jsonc     налаштування Worker: що викладати і як обробляти адреси
.assetsignore      що НЕ потрапляє на сайт (tools/, README, .github …)
worker/index.js    "/" і "/en/" → index.html, "/about" → about.html, інше → 404.html
```

Адреси ті самі, що були на GitHub Pages: `/about.html`, `/articles/…/x.html`
відкриваються без редиректів.

Перевірити локально: `npx wrangler dev` → http://localhost:8787

## Домен

DNS домену `code38.com.ua` обслуговує Cloudflare. Домен прив'язаний до Worker
у **Workers & Pages → code38 → Settings → Domains & Routes** (`code38.com.ua`
і `www.code38.com.ua`). Записи DNS і сертифікат Cloudflare створює сам.
`www` → `code38.com.ua` перенаправляє правило в **Rules → Redirect Rules**.

## Анонси в Telegram

Після кожного `git push`, що змінює `assets/articles.js`, GitHub Actions
(`.github/workflows/telegram-announce.yml`) публікує в канал усі статті,
яких ще немає в `assets/announced.json`: превʼю-картинку, заголовок, опис,
хештеги і кнопку «Читати статтю». Бот чекає, поки сторінка з'явиться на сайті.

Налаштування (один раз): Settings → Secrets and variables → Actions →
`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (напр. `@code38ua`),
необовʼязково `TELEGRAM_CHAT_ID_EN` для англійського каналу.

Вручну: Actions → «Анонси в Telegram» → Run workflow (можна вказати id статті
для повторної публікації або увімкнути пробний запуск).
