// 粒子轉場簡報系統 PWA 離線快取 Service Worker（支援 GitHub Pages 子路徑與斷網放映）
const CACHE_NAME = 'particle-presentation-v2';
const CORE_SHELL_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './decks/decks.json',
  './decks/disease-vector-demo/manifest.json',
  './decks/disease-vector-demo/clips/black-death-europe-map.html',
  './slides/manifest.json',
  './clips/neural-pulse.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_SHELL_URLS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((staleKey) => caches.delete(staleKey)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML 入口與 JSON 清單：網路優先（確保新版部署立即生效），斷網時無縫回退離線快取
  const isNetworkFirst =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.json');

  if (isNetworkFirst) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') {
              return caches.match('./index.html');
            }
            return new Response('Offline', { status: 503 });
          }),
        ),
    );
    return;
  }

  // 靜態資源（JS/CSS/PDF Worker/PDF 簡報/圖片/影片）：快取優先，略過 206 分段串流回應避免 Cache API 報錯
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => cached);

      return cached || networkFetch;
    }),
  );
});
