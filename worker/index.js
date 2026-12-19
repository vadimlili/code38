// CODE38 — маршрутизація для Cloudflare Workers.
// Наявні файли (статті .html, assets/*, feed.xml…) Cloudflare віддає сам,
// цей код запускається лише для адрес, яким не відповідає жоден файл.
// Він повторює поведінку GitHub Pages, тож усі старі посилання працюють:
//   /  та  /en/            → index.html у цій папці
//   /en                    → 301 на /en/
//   /about                 → about.html
//   інше                   → 404.html зі статусом 404
// www.code38.com.ua → code38.com.ua робить правило Redirect Rules у панелі Cloudflare.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const asset = (path) => env.ASSETS.fetch(new URL(path, url));
    const path = url.pathname;

    if (path.endsWith("/")) {
      const r = await asset(path + "index.html");
      if (r.ok) return r;
    } else if (!/\.[a-z0-9]+$/i.test(path)) {
      const page = await asset(path + ".html");
      if (page.ok) return page;
      const dir = await asset(path + "/index.html");
      if (dir.ok) {
        url.pathname = path + "/";
        return Response.redirect(url.toString(), 301);
      }
    }

    const nf = await asset("/404.html");
    return new Response(nf.body, { status: 404, headers: nf.headers });
  },
};
