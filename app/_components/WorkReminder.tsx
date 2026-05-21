'use client';

/**
 * 老板端 30 分钟工作提醒
 *
 * 触发条件:
 *   - 仅在 role === 'boss' 时渲染
 *   - 累计活跃使用满 30 分钟 → 弹窗
 *   - 用户无操作超过 5 分钟 → 暂停计时(不算工作中)
 *   - 关闭弹窗后 → 重置计时,从头再来
 *
 * 设计:工业风(深色 + 高对比 + 等宽字体 + 安全色 accent + 边角标记)
 */

import { useEffect, useRef, useState } from 'react';

const ACTIVE_THRESHOLD_MS = 30 * 60 * 1000; // 30 min
const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 min 没操作 = 已离开
const TICK_INTERVAL_MS = 30 * 1000; // 30 秒 tick 一次

export function WorkReminder({ role }: { role: 'boss' | 'manager' | null }) {
    const [show, setShow] = useState(false);
    const lastActivityRef = useRef<number>(Date.now());
    const activeAccumMsRef = useRef<number>(0);
    const lastTickRef = useRef<number>(Date.now());

    useEffect(() => {
        if (role !== 'boss') return;

        // 任何用户输入都更新最后活动时间
        const updateActivity = () => {
            lastActivityRef.current = Date.now();
        };
        const events = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
        events.forEach((e) =>
            window.addEventListener(e, updateActivity, { passive: true }),
        );

        // tick 计时器:每 30s 检查一次
        const interval = setInterval(() => {
            const now = Date.now();
            const sinceLastActivity = now - lastActivityRef.current;
            const sinceLastTick = now - lastTickRef.current;
            lastTickRef.current = now;

            // 5 分钟内有操作 → 累计 sinceLastTick 到活跃时长
            if (sinceLastActivity < IDLE_TIMEOUT_MS) {
                activeAccumMsRef.current += sinceLastTick;
            }

            // 达到 30 分钟 → 弹窗
            if (activeAccumMsRef.current >= ACTIVE_THRESHOLD_MS && !show) {
                setShow(true);
            }
        }, TICK_INTERVAL_MS);

        return () => {
            events.forEach((e) => window.removeEventListener(e, updateActivity));
            clearInterval(interval);
        };
    }, [role, show]);

    function handleClose() {
        // 重置计时,关掉弹窗 → 下一个 30 分钟开始
        activeAccumMsRef.current = 0;
        lastActivityRef.current = Date.now();
        lastTickRef.current = Date.now();
        setShow(false);
    }

    function handleSnooze() {
        // 再等 10 分钟提醒(从 20 分钟重新累计)
        activeAccumMsRef.current = ACTIVE_THRESHOLD_MS - 10 * 60 * 1000;
        lastActivityRef.current = Date.now();
        lastTickRef.current = Date.now();
        setShow(false);
    }

    if (role !== 'boss' || !show) return null;

    return (
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center px-4 backdrop-blur-sm bg-black/60"
            role="dialog"
            aria-modal="true"
        >
            <div
                className="relative max-w-md w-full bg-[#0F1115] text-zinc-100 font-mono border border-zinc-700 shadow-2xl animate-bubble-pop"
                style={{
                    backgroundImage:
                        'linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)',
                    backgroundSize: '24px 24px',
                }}
            >
                {/* 边角标记 - 工业图纸样式 */}
                <CornerMark className="top-0 left-0 border-t-2 border-l-2" />
                <CornerMark className="top-0 right-0 border-t-2 border-r-2" />
                <CornerMark className="bottom-0 left-0 border-b-2 border-l-2" />
                <CornerMark className="bottom-0 right-0 border-b-2 border-r-2" />

                {/* 顶部高亮条 + 警示色 */}
                <div className="bg-[#F59E0B] text-black px-5 py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold tracking-[0.2em]">
                            ⏱ NOTIFICATION
                        </span>
                        <span className="text-[10px] opacity-60">— SYS / 0030</span>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="关闭"
                        className="text-black/70 hover:text-black text-lg leading-none"
                    >
                        ×
                    </button>
                </div>

                {/* 主体 */}
                <div className="px-7 py-8">
                    {/* 编号 + 时间 stamp */}
                    <div className="flex items-center justify-between text-[10px] text-zinc-500 mb-5 tracking-widest">
                        <span>// REMINDER · BOSS</span>
                        <span>{new Date().toLocaleTimeString('zh-CN', { hour12: false })}</span>
                    </div>

                    {/* 大标题 */}
                    <div className="text-xs text-[#F59E0B] tracking-[0.3em] mb-3">
                        SESSION · 30 MIN
                    </div>
                    <h2 className="text-2xl font-bold tracking-wide leading-snug mb-1 text-white">
                        你已持续工作 30 分钟
                    </h2>
                    <div className="text-sm text-zinc-300 leading-relaxed mt-4 space-y-1">
                        <p>· 是时候伸展身体</p>
                        <p>· 补充水分</p>
                        <p className="text-[#F59E0B] mt-3 tracking-wider">
                            · 想想我啦 ❤
                        </p>
                    </div>

                    {/* 分割线 */}
                    <div className="my-7 border-t border-dashed border-zinc-700" />

                    {/* 按钮 */}
                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={handleSnooze}
                            className="flex-1 py-2.5 text-xs tracking-[0.2em] uppercase border border-zinc-600 text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
                        >
                            稍后 · 10 min
                        </button>
                        <button
                            type="button"
                            onClick={handleClose}
                            className="flex-1 py-2.5 text-xs tracking-[0.2em] uppercase bg-[#F59E0B] text-black font-bold hover:bg-[#FBBF24] transition"
                        >
                            收到 · OK
                        </button>
                    </div>

                    {/* footer mark */}
                    <div className="mt-6 text-[10px] text-zinc-600 tracking-[0.3em] text-center">
                        — END OF MESSAGE —
                    </div>
                </div>
            </div>
        </div>
    );
}

function CornerMark({ className = '' }: { className?: string }) {
    return (
        <span
            className={`absolute w-3 h-3 border-[#F59E0B] pointer-events-none ${className}`}
            style={{ borderStyle: 'solid' }}
        />
    );
}
