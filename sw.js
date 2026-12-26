// VERSION と FILES は build.mjs が埋め込む。内容が変わるとこのファイルも変わり、端末が更新に気づく。
const VERSION = '9138d98e';
const FILES = {"app.css":"196a832f0aa03f8ff3baa83aa406aebe5fb48033396839e1fc689a0543ec2866","book.html":"c9c1f6c3a8cc81194a327ffb50fef485c76034d3ec2314ba574c2034f04726ab","book.js":"3c4268cda20d73f1db96edaf2785288d2e557c81e34ec4fcb34c1c89c2940fbc","config.json":"240ee66cb56b7d89561795b51a6b5774ede911f2f32bf94a2b58dbb70d8a3805","core.js":"d0864198292ddc72ed915a4a1d1c842686b1548b927cca268473930ff118eff5","data/74c50e15f79e35d1a136.bin":"1a4a0a457f4ec07c22cbe5b13a2af3575ac6e1acc7c964b16510dc915167611d","data/c294c8b8fb4be06ae33d.bin":"06ec3b1cffe28abe3d217e1d87f7888da18a5f870ba1cc36956e25faf6a5fa64","data/cd7ee8a7313c9e632baf.bin":"a2155c90a9e7c9c6589c832c1eb012e2bc2010815d586ed1003bb0fcca051bc9","data/dc912213e885c2379b87.bin":"603640e0ecb72ff371e465eb0e8eddde597b82cf04b619c13832e111ebe8782c","data/fa903c788e8b16ffd4ab.bin":"e933017eb0f97c5b5c1d0432d667910c9bd6f80782ab5ace585add80fc7e953d","icon-180.png":"6b00315fce916184c42c6bff2ad7377403510fa6868272242f5720ed3c7cf6bc","icon-192.png":"cfde7568a7f5ce8d48b7970f1fc7b564fe565e399d6b2257459db6b5ee0600e0","icon-512.png":"cb6788ec34e62f959ae59864387d55b46e72f30160e2ab3a66000c0601d8e2d9","index.html":"0b6b61630a2467a287b8bcef55f4983c3abb6954cb8b7479a6d6daeebddf4949","manifest.webmanifest":"251e908a6d3de6081dc76c4682ce674812fb9b1fa639fe76877d506cbc412712","runtime.js":"bc880db13632e3d08b80b98d84ec9e5dc6f3fb600b2a446a57004bd0644a7f68","shelf.js":"e374302efb0bc7b0c351e52e6032e1d3c8e7d62bfb06b83eccd8d725d5dfec6e"}; // { パス: SHA-256 }
const PREFIX = 'tabi-zukan-'; // 同じ github.io の別アプリのキャッシュには触らない
const CACHE = PREFIX + VERSION;
const url = (p) => new URL(p, self.registration.scope).href;

async function reuse(path, hash) {
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX)) continue;
    const r = await (await caches.open(name)).match(url(path));
    if (r && r.headers.get('x-sha256') === hash) return r;
  }
}
async function download(path, hash) {
  const r = await fetch(`${url(path)}?v=${hash.slice(0, 16)}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  const body = await r.arrayBuffer();
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (digest !== hash) throw new Error(`${path}: 中身が一致しません`);
  return new Response(body, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'x-sha256': hash } });
}
// 全部そろうまで新しい版に切り替えない。途中で切れても、保存できた分は次回に使う。
async function fill() {
  const cache = await caches.open(CACHE);
  const entries = Object.entries(FILES);
  let done = 0;
  for (const [path, hash] of entries) {
    const kept = await reuse(path, hash);
    await cache.put(url(path), kept || await download(path, hash));
    done++;
    for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage({ type: 'progress', done, total: entries.length });
  }
}

self.addEventListener('install', (e) => e.waitUntil(fill().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => {
  if (e.data === 'repair') e.waitUntil(fill().catch(() => {}));
  if (e.data === 'status') {
    e.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      const have = (await Promise.all(Object.keys(FILES).map((p) => cache.match(url(p))))).filter(Boolean).length;
      e.ports[0].postMessage({ version: VERSION, have, total: Object.keys(FILES).length });
    })());
  }
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  const scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname)) return;
  const path = decodeURIComponent(u.pathname.slice(scope.pathname.length)) || 'index.html';
  if (!Object.hasOwn(FILES, path)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(url(path))).then((r) => r || fetch(e.request)));
});
