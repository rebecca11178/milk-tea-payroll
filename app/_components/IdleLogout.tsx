'use client';

/**
 * 空闲超时自动登出 — 仅在登录状态时挂载
 *
 * 触发条件:
 *   - 用户连续 1 小时无操作(无 mouse/key/scroll/click/touch)
 *   - 触发 → 调 signOutAction('idle') → 自动跳 /login?err=idle
 *
 * 提示:在登录页会显示 "账号验证失败 · 您已超过 1 小时未操作,请重新登录"
 */

import { useEffect, useRef } from 'react';
import { signOutAction } from '../login/actions';

const IDLE_TIMEOUT_MS = 60 * 60 * 1000; // 1 hour
const CHECK_INTERVAL_MS = 60 * 1000; // every minute check

export function IdleLogout({ role }: { role: 'boss' | 'manager' | null }) {
    const lastActivityRef = useRef<number>(Date.now());

    useEffect(() => {
        if (!role) return; // 未登录不挂

        const updateActivity = () => {
            lastActivityRef.current = Date.now();
        };
        const events = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
        events.forEach((e) =>
            window.addEventListener(e, updateActivity, { passive: true }),
        );

        const interval = setInterval(() => {
            const now = Date.now();
            if (now - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
                // 超时 → 触发 server action 登出
                clearInterval(interval);
                events.forEach((e) =>
                    window.removeEventListener(e, updateActivity),
                );
                void signOutAction('idle');
            }
        }, CHECK_INTERVAL_MS);

        return () => {
            events.forEach((e) =>
                window.removeEventListener(e, updateActivity),
            );
            clearInterval(interval);
        };
    }, [role]);

    return null;
}
