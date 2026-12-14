/* =========================================================
   三角洲行动手游 · 灵敏度调校 — Service Worker
   - install：预缓存静态资源（逐个 add，缺一个不影响整体安装）
   - activate：清理旧版本缓存，立即接管
   - fetch：导航 network-first（离线回退 index.html）
            静态资源 cache-first
   版本号改动即可整体失效：CACHE_VERSION 'v1.0.0' → 'v1.0.1'
   ========================================================= */

const CACHE_VERSION = 'v1.0.0';
const CACHE_NAME = 'df-sens-' + CACHE_VERSION;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

/* ---------------- install ---------------- */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      try {
        // cache: 'reload' 绕过 HTTP 缓存，确保拿到最新文件
        await cache.add(new Request(url, { cache: 'reload' }));
      } catch (err) {
        // 图标可能还没生成（npm run icons 之前），单条失败不阻断安装
        console.warn('[sw] precache miss:', url, err && err.message);
      }
    }));
    await self.skipWaiting();
  })());
});

/* ---------------- activate ---------------- */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => {
      if (key !== CACHE_NAME) return caches.delete(key);
      return Promise.resolve(false);
    }));
    await self.clients.claim();
  })());
});

/* ---------------- helpers ---------------- */
function isSameOrigin(url) {
  try {
    return new URL(url).origin === self.location.origin;
  } catch (err) {
    return false;
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok && fresh.type === 'basic') {
      cache.put(request, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    // 离线导航回退：任何路径都回 index.html（SPA 式兜底）
    const fallback = await cache.match('./index.html') || await cache.match('./');
    if (fallback) return fallback;
    return new Response(
      '<!DOCTYPE html><meta charset="utf-8"><title>离线</title>'
      + '<body style="background:#0c1014;color:#e8eef5;font:16px/1.6 system-ui;display:grid;place-items:center;height:100vh;margin:0;text-align:center">'
      + '<div><h1 style="font-size:18px">当前离线</h1>'
      + '<p style="color:#8ea2b6;font-size:13px">页面尚未缓存完成，请联网后再打开一次。</p></div></body>',
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: false });
  if (cached) return cached;
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok && fresh.type === 'basic') {
      cache.put(request, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const again = await cache.match(request);
    if (again) return again;
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

/* ---------------- fetch ---------------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // 只处理 GET，且只处理同源请求
  if (req.method !== 'GET') return;
  if (!isSameOrigin(req.url)) return;

  // 页面导航：network-first
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req));
    return;
  }

  // 静态资源：cache-first
  event.respondWith(cacheFirst(req));
});

/* ---------------- 手动更新 ---------------- */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
