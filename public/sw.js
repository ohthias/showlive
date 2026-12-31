/*
 * Modo sem internet da mesa e do credenciamento por link. Guarda a última
 * página que abriu inteira e os arquivos que ela usa; o resto do site passa
 * direto. Só devolve a cópia quando a rede falha ou demora demais.
 */
const CACHE = "showlive-offline-v1";
const PAGES = /^\/(mesa|credenciamento)\/[^/]+\/?$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("showlive-offline-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

/** Página que virou outra (código trocado, saiu da mesa) não substitui a boa. */
const good = (r) => r.ok && !r.redirected && (r.headers.get("content-type") || "").includes("text/html");

async function keep(path, assets) {
  const cache = await caches.open(CACHE);
  const page = await fetch(path, { credentials: "same-origin", headers: { Accept: "text/html" } });
  if (!good(page)) return;
  await Promise.all(
    assets.map(async (a) => {
      if (await cache.match(a)) return;
      const r = await fetch(a).catch(() => null);
      if (r && r.ok) await cache.put(a, r);
    }),
  );
  await cache.put(path, page);
  // Arquivos de versões antigas do site só ocupam espaço.
  const wanted = new Set(assets);
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (p.startsWith("/_next/") && !wanted.has(p)) await cache.delete(req);
  }
}

self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type === "keep" && PAGES.test(d.path) && Array.isArray(d.assets))
    e.waitUntil(keep(d.path, d.assets.filter((a) => typeof a === "string" && a.startsWith("/_next/static/"))).catch(() => undefined));
  if (d.type === "forget") e.waitUntil(caches.delete(CACHE));
});

async function page(req, path) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(path);
  if (!saved) return fetch(req);
  const timer = new Promise((ok) => setTimeout(() => ok(null), 6000));
  const live = fetch(req).catch(() => null);
  const r = await Promise.race([live, timer]);
  // Erro do servidor também usa a cópia; "não encontrado" e redirecionamento são respostas de verdade.
  return r && r.status < 500 ? r : saved;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate" && PAGES.test(url.pathname)) e.respondWith(page(e.request, url.pathname));
  else if (url.pathname.startsWith("/_next/static/")) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
