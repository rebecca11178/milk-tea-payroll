/**
 * Service Worker - 暴富奶茶店 PWA
 *
 * 缓存策略:
 *   - 静态资源(JS/CSS/字体/图标)→ cache-first(最长 7 天)
 *   - 页面 HTML → network-first(优先新鲜,网络失败回退缓存)
 *   - API 请求 / Supabase → 不缓存(总是直连)
 *   - 离线时所有 fetch 失败 → 返回离线兜底页
 *
 * Push 通知:见底部 push / notificationclick handler
 */

const CACHE_NAME = 'baofu-v1';
const STATIC_CACHE = 'baofu-static-v1';
const PAGES_CACHE = 'baofu-pages-v1';
const OFFLINE_URL = '/offline.html';

// 安装时预缓存关键资源
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE).then((cache) => {
            return cache.addAll([OFFLINE_URL]);
        }),
    );
    self.skipWaiting();
});

// 激活时清理旧版本缓存
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((names) =>
            Promise.all(
                names
                    .filter(
                        (n) =>
                            n !== STATIC_CACHE &&
                            n !== PAGES_CACHE &&
                            n !== CACHE_NAME,
                    )
                    .map((n) => caches.delete(n)),
            ),
        ),
    );
    self.clients.claim();
});

// fetch 拦截
self.addEventListener('fetch', (event) => {
    const req = event.request;
    // 只处理 GET 请求
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // 不缓存:Supabase API / 第三方接口 / 跨域
    if (
        url.hostname.includes('supabase.co') ||
        url.hostname.includes('supabase.in') ||
        url.origin !== self.location.origin
    ) {
        return; // 让浏览器原生处理
    }

    // 不缓存:Server Action / API Route
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/data/')) {
        return;
    }

    // 静态资源(_next/static/* · 字体 · icon)→ cache-first
    const isStaticAsset =
        url.pathname.startsWith('/_next/static/') ||
        url.pathname === '/icon' ||
        url.pathname === '/apple-icon' ||
        url.pathname === '/manifest.webmanifest' ||
        /\.(woff2?|ttf|eot|ico|png|jpg|jpeg|svg|gif|webp)$/i.test(url.pathname);

    if (isStaticAsset) {
        event.respondWith(
            caches.match(req).then((cached) => {
                if (cached) return cached;
                return fetch(req).then((resp) => {
                    if (resp.ok) {
                        const clone = resp.clone();
                        caches.open(STATIC_CACHE).then((cache) => cache.put(req, clone));
                    }
                    return resp;
                });
            }),
        );
        return;
    }

    // 页面 HTML → network-first
    event.respondWith(
        fetch(req)
            .then((resp) => {
                // 成功 → 顺手缓存一份(给离线用)
                if (resp.ok && req.headers.get('accept')?.includes('text/html')) {
                    const clone = resp.clone();
                    caches.open(PAGES_CACHE).then((cache) => cache.put(req, clone));
                }
                return resp;
            })
            .catch(() => {
                // 网络挂了 → 找缓存
                return caches.match(req).then((cached) => {
                    if (cached) return cached;
                    // 缓存也没有 → 兜底页
                    return caches.match(OFFLINE_URL);
                });
            }),
    );
});

// ============================================================
// Push 推送通知 — 准备给后续 push 功能用
// ============================================================
self.addEventListener('push', (event) => {
    if (!event.data) return;
    let data;
    try {
        data = event.data.json();
    } catch {
        data = { title: '暴富', body: event.data.text() };
    }

    const title = data.title || '暴富奶茶店';
    const options = {
        body: data.body || '',
        icon: '/icon',
        badge: '/icon',
        tag: data.tag || 'baofu',
        data: { url: data.url || '/' },
        vibrate: [80, 40, 80],
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

// 点通知 → 聚焦或打开应用
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = event.notification.data?.url || '/';
    event.waitUntil(
        self.clients
            .matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                // 如果已有窗口开着,聚焦它
                for (const client of clientList) {
                    if ('focus' in client) {
                        client.navigate(url);
                        return client.focus();
                    }
                }
                // 否则开新窗口
                if (self.clients.openWindow) {
                    return self.clients.openWindow(url);
                }
            }),
    );
});
