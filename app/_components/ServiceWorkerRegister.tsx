'use client';

/**
 * 在浏览器注册 Service Worker
 *   - 仅在生产 + 支持 SW 的浏览器执行
 *   - SW 文件 public/sw.js,自动在根域被服务
 *   - 每次有新 SW 版本会自动 skipWaiting 接管
 */

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!('serviceWorker' in navigator)) return;

        // 开发模式不注册 — 避免缓存阻碍调试
        if (process.env.NODE_ENV !== 'production') return;

        const register = async () => {
            try {
                const reg = await navigator.serviceWorker.register('/sw.js', {
                    scope: '/',
                });
                // 检测新版本 SW,自动 reload
                reg.addEventListener('updatefound', () => {
                    const newWorker = reg.installing;
                    if (!newWorker) return;
                    newWorker.addEventListener('statechange', () => {
                        if (
                            newWorker.state === 'installed' &&
                            navigator.serviceWorker.controller
                        ) {
                            // 有更新可用 — 静默重载,让用户看到最新代码
                            // 不弹提示是为了体验顺畅
                            // window.location.reload();
                        }
                    });
                });
            } catch (e) {
                console.warn('[SW] register failed:', e);
            }
        };

        // 让首屏渲染先跑完再注册
        if (document.readyState === 'complete') {
            register();
        } else {
            window.addEventListener('load', register, { once: true });
        }
    }, []);

    return null;
}
