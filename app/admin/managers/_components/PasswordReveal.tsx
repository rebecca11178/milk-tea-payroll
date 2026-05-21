'use client';

import { useState } from 'react';

/**
 * 现存密码展示 — 默认隐藏成 ********
 *   点 👁 切换显示;点 📋 复制到剪贴板
 *   仅在 /admin/managers 老板端使用,因为只有老板能看到该列
 */
export function PasswordReveal({ password }: { password: string | null }) {
    const [show, setShow] = useState(false);
    const [copied, setCopied] = useState(false);

    if (!password) {
        return (
            <span className="text-xs text-muted italic">
                未记录,改一次密码即可
            </span>
        );
    }

    async function copy() {
        if (!password) return;
        try {
            await navigator.clipboard.writeText(password);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
        } catch {
            // 老旧浏览器降级:用临时 textarea
            const ta = document.createElement('textarea');
            ta.value = password;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
        }
    }

    return (
        <div className="inline-flex items-center gap-2">
            <code
                className={`font-num text-sm bg-brand-mist/60 px-2 py-1 rounded select-all ${
                    show ? 'text-brand-ink' : 'tracking-widest text-muted'
                }`}
                title={show ? '已显示真实密码' : '点 👁 查看'}
            >
                {show ? password : '••••••••'}
            </code>
            <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="text-base hover:scale-110 transition"
                title={show ? '隐藏' : '显示密码'}
            >
                {show ? '🙈' : '👁'}
            </button>
            <button
                type="button"
                onClick={copy}
                className="text-xs text-brand-deep hover:underline"
                title="复制到剪贴板"
            >
                {copied ? '✅ 已复制' : '📋 复制'}
            </button>
        </div>
    );
}
