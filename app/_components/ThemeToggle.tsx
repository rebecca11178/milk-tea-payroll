'use client';

/**
 * 浅色 / 深色 切换按钮
 * 偏好存 localStorage('baofu-theme': 'light' | 'dark')
 * 初始化在 layout.tsx 里的 inline script 完成,避免 hydrate 前闪烁
 */
import { useState, useEffect } from 'react';
import { Sun, Moon } from 'lucide-react';

export function ThemeToggle() {
    const [dark, setDark] = useState(false);

    // 初次挂载时读 dom 上 className(因为脚本已经处理过 localStorage)
    useEffect(() => {
        setDark(document.documentElement.classList.contains('dark'));
    }, []);

    function toggle() {
        const next = !dark;
        setDark(next);
        if (next) {
            document.documentElement.classList.add('dark');
            try {
                localStorage.setItem('baofu-theme', 'dark');
            } catch {}
        } else {
            document.documentElement.classList.remove('dark');
            try {
                localStorage.setItem('baofu-theme', 'light');
            } catch {}
        }
    }

    return (
        <button
            type="button"
            onClick={toggle}
            aria-label={dark ? '切换到浅色' : '切换到深色'}
            title={dark ? '切换到浅色' : '切换到深色'}
            className="p-2 rounded-[8px] hover:bg-[var(--color-bg-subtle)] transition text-[var(--color-text-mid)]"
        >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
    );
}
