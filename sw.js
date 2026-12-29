// VERSION と FILES は build.mjs が埋め込む。内容が変わるとこのファイルも変わり、端末が更新に気づく。
const VERSION = 'a3e05dd7';
const FILES = {"app.css":"6a2ae9a6abc011511f4a43c307171ee7b4cba2b1cdf809308c409a17a0cab386","book.html":"c9c1f6c3a8cc81194a327ffb50fef485c76034d3ec2314ba574c2034f04726ab","book.js":"3c4268cda20d73f1db96edaf2785288d2e557c81e34ec4fcb34c1c89c2940fbc","config.json":"240ee66cb56b7d89561795b51a6b5774ede911f2f32bf94a2b58dbb70d8a3805","core.js":"d0864198292ddc72ed915a4a1d1c842686b1548b927cca268473930ff118eff5","data/74c50e15f79e35d1a136.bin":"345e0df2de74c40c820d5d8fb2f4f238a472d4af601861193e75aec0208badbe","data/c294c8b8fb4be06ae33d.bin":"ef9a45a81707338f88a5be1fc70e749f95642f7200d9485a58abe59646e2a5ff","data/cd7ee8a7313c9e632baf.bin":"a2155c90a9e7c9c6589c832c1eb012e2bc2010815d586ed1003bb0fcca051bc9","data/dc912213e885c2379b87.bin":"ae20370cf6a24dba47a94dcb8ee17d0ad9508168618bfede78e7818215de0613","data/fa903c788e8b16ffd4ab.bin":"030a4887335abbd118655f94ca43b6806babf0c3b8b7519177c76002fb7da37e","icon-180.png":"6b00315fce916184c42c6bff2ad7377403510fa6868272242f5720ed3c7cf6bc","icon-192.png":"cfde7568a7f5ce8d48b7970f1fc7b564fe565e399d6b2257459db6b5ee0600e0","icon-512.png":"cb6788ec34e62f959ae59864387d55b46e72f30160e2ab3a66000c0601d8e2d9","index.html":"b9305429dcdabf59436d1eabb8261e86ad31de29db805b37481d3d2e548186a7","manifest.webmanifest":"251e908a6d3de6081dc76c4682ce674812fb9b1fa639fe76877d506cbc412712","runtime.js":"7372d58e8f1229a3302156f50ae3713e0553a436c7d9f459a1840ecc097f9ef6","shelf.js":"e679d0e9e9c07c3f5fe0549e55e390f7c8cce1f904af7d15d871710910c138a4"}; // { パス: SHA-256 }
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
