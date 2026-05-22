'use client';

/**
 * 设备被挤掉 — 会话过期模态框
 *
 * 配套场景:
 *   - 老板/店长在 B 设备登录后,A 设备访问任意页 → layout 检测到 deviceMismatch
 *   - layout 已经做了 server-side 登出 + 清 cookie
 *   - 这个模态框只负责:展示提示文案 + 5 秒倒计时自动跳转登录页
 *
 * 设计:V3 品牌色(深森林绿 + 暖白)· 中央卡 + 背景模糊 · 跟整站语言一致
 */

import { useState, useEffect } from 'react';
import { signOutAction } from '../login/actions';

export function DeviceTakenModal() {
    const [count, setCount] = useState(5);

    useEffect(() => {
        const interval = setInterval(() => {
            setCount((c) => {
                if (c <= 1) {
                    clearInterval(interval);
                    // server action:登出 + 清 cookie + 跳 /login?err=device_taken
                    void signOutAction('device_taken');
                    return 0;
                }
                return c - 1;
            });
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    function goLogin() {
        void signOutAction('device_taken');
    }

    return (
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center px-4 backdrop-blur-md animate-[fadeIn_0.25s_ease-out]"
            style={{ backgroundColor: 'rgba(10, 61, 44, 0.45)' }}
            role="dialog"
            aria-modal="true"
        >
            <div
                className="max-w-[440px] w-full rounded-[16px] p-7 md:p-8 animate-[slideUp_0.35s_cubic-bezier(0.16,1,0.3,1)]"
                style={{
                    backgroundColor: 'var(--color-bg-surface)',
                    border: '1px solid var(--color-border-soft)',
                    boxShadow: 'var(--shadow-elevated)',
                }}
            >
                {/* 顶部 mono 角标 + 标题 */}
                <div
                    className="text-[10px] uppercase tracking-[0.4em] font-mono mb-3"
                    style={{ color: 'var(--color-text-faint)' }}
                >
                    / Session Expired
                </div>

                <div className="flex items-baseline gap-3 mb-4">
                    <span className="text-2xl" style={{ color: 'var(--color-champagne-deep)' }}>
                        ⚠
                    </span>
                    <h2
                        className="text-2xl font-bold"
                        style={{ color: 'var(--color-forest)' }}
                    >
                        会话已过期
                    </h2>
                </div>

                {/* 分割线 */}
                <div
                    className="h-px mb-5"
                    style={{ background: 'var(--color-border-strong)' }}
                />

                {/* 内容 */}
                <p
                    className="text-[15px] leading-relaxed mb-2"
                    style={{ color: 'var(--color-text-strong)' }}
                >
                    该账号已在另外设备登录
                </p>
                <p
                    className="text-sm mb-7"
                    style={{ color: 'var(--color-text-mid)' }}
                >
                    请确认密码安全性
                </p>

                {/* 按钮 */}
                <button
                    type="button"
                    onClick={goLogin}
                    className="tap-target w-full font-medium py-3 rounded-[8px] transition hover:opacity-90 text-sm tracking-wider flex items-center justify-center gap-2"
                    style={{
                        backgroundColor: 'var(--color-forest)',
                        color: '#FAFAF7',
                        minHeight: '48px',
                    }}
                >
                    <span>立即重新登录</span>
                    <span>→</span>
                </button>

                {/* 倒计时 */}
                <p
                    className="text-xs text-center mt-4 font-mono"
                    style={{ color: 'var(--color-text-dim)' }}
                >
                    {count > 0 ? (
                        <>
                            <span style={{ color: 'var(--color-champagne-deep)' }}>
                                {count}
                            </span>{' '}
                            秒后自动跳转
                        </>
                    ) : (
                        '正在跳转...'
                    )}
                </p>

                {/* 底部细节 */}
                <div
                    className="mt-6 pt-4 text-center text-[10px] uppercase tracking-[0.3em] font-mono"
                    style={{
                        borderTop: '1px dashed var(--color-border-soft)',
                        color: 'var(--color-text-faint)',
                    }}
                >
                    / Baofu · 暴富奶茶店
                </div>
            </div>
        </div>
    );
}
