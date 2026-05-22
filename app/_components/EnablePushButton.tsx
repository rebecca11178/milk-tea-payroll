'use client';

/**
 * 启用推送通知按钮
 *   - 点击 → 请求通知权限 → 订阅 Push → 保存到 DB
 *   - 仅在已安装 PWA + 浏览器支持 + 已登录时显示
 *   - iOS 仅在添加到主屏幕后能用(iOS 16.4+ 才支持 Web Push)
 */

import { useEffect, useState } from 'react';
import { saveSubscriptionAction, removeSubscriptionAction } from '../_actions/push';

const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

function urlBase64ToUint8Array(base64: string): Uint8Array {
    const padding = '='.repeat((4 - (base64.length % 4)) % 4);
    const cleaned = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(cleaned);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}

export function EnablePushButton() {
    const [supported, setSupported] = useState(false);
    const [subscribed, setSubscribed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState('');

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const ok =
            'serviceWorker' in navigator &&
            'PushManager' in window &&
            'Notification' in window;
        setSupported(ok);
        if (!ok) return;

        // 检查是否已订阅
        navigator.serviceWorker.ready.then(async (reg) => {
            const sub = await reg.pushManager.getSubscription();
            setSubscribed(!!sub);
        });
    }, []);

    async function enable() {
        setMsg('');
        setLoading(true);
        try {
            // 1. 请求通知权限
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') {
                setMsg('未授予通知权限');
                setLoading(false);
                return;
            }

            // 2. 拿 SW registration
            const reg = await navigator.serviceWorker.ready;

            // 3. 订阅 push
            const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC) as BufferSource,
            });

            // 4. 序列化 + 写 DB
            const json = sub.toJSON();
            const result = await saveSubscriptionAction({
                endpoint: json.endpoint!,
                keys: {
                    p256dh: json.keys!.p256dh!,
                    auth: json.keys!.auth!,
                },
            });
            if (result.error) {
                setMsg('保存失败:' + result.error);
                await sub.unsubscribe();
            } else {
                setSubscribed(true);
                setMsg('已开启 ✓');
            }
        } catch (e) {
            setMsg('订阅失败:' + (e instanceof Error ? e.message : String(e)));
        }
        setLoading(false);
    }

    async function disable() {
        setMsg('');
        setLoading(true);
        try {
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.getSubscription();
            if (sub) {
                const endpoint = sub.endpoint;
                await sub.unsubscribe();
                await removeSubscriptionAction(endpoint);
            }
            setSubscribed(false);
            setMsg('已关闭');
        } catch (e) {
            setMsg('退订失败:' + (e instanceof Error ? e.message : String(e)));
        }
        setLoading(false);
    }

    if (!supported) {
        return (
            <div
                className="text-xs"
                style={{ color: 'var(--color-text-faint)' }}
            >
                · 本浏览器不支持通知(iOS 需先「添加到主屏幕」)
            </div>
        );
    }

    return (
        <div className="flex items-center gap-3 flex-wrap">
            {subscribed ? (
                <button
                    type="button"
                    onClick={disable}
                    disabled={loading}
                    className="tap-target rounded-[8px] px-4 py-2 text-xs font-medium transition disabled:opacity-50"
                    style={{
                        backgroundColor: 'var(--color-bg-page)',
                        border: '1px solid var(--color-border-strong)',
                        color: 'var(--color-text-strong)',
                        minHeight: '40px',
                    }}
                >
                    {loading ? '处理中...' : '🔕 关闭推送'}
                </button>
            ) : (
                <button
                    type="button"
                    onClick={enable}
                    disabled={loading}
                    className="tap-target rounded-[8px] px-4 py-2 text-xs font-medium transition disabled:opacity-50"
                    style={{
                        backgroundColor: 'var(--color-forest)',
                        color: '#FAFAF7',
                        minHeight: '40px',
                    }}
                >
                    {loading ? '订阅中...' : '🔔 开启推送通知'}
                </button>
            )}
            {msg && (
                <span
                    className="text-xs font-mono"
                    style={{ color: 'var(--color-text-dim)' }}
                >
                    {msg}
                </span>
            )}
        </div>
    );
}
