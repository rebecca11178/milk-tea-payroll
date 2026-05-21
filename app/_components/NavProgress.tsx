'use client';

/**
 * 顶部导航进度条
 *
 * 解决"点击没反应"的体感问题:
 *   - 用户点击 <Link> 或 <a> 的瞬间,顶部出现 2px 进度条
 *   - 进度条快速爬到 80% 停住(给用户"系统在响应"的反馈)
 *   - 路由切换完成 → 进度条冲到 100% → 淡出
 *
 * 关键:在网络慢的环境下(中国用户访问新加坡 Vercel),
 *      这个反馈让用户知道"系统在工作",不会以为卡了乱点
 */

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export function NavProgress() {
    const [progress, setProgress] = useState<number>(0);
    const [visible, setVisible] = useState(false);
    const pathname = usePathname();
    const searchParams = useSearchParams();

    // 路由变化 → 进度冲到 100 → 淡出
    useEffect(() => {
        if (visible) {
            setProgress(100);
            const t = setTimeout(() => {
                setVisible(false);
                setProgress(0);
            }, 200);
            return () => clearTimeout(t);
        }
    }, [pathname, searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

    // 拦截所有内部链接点击 → 启动进度条
    useEffect(() => {
        function onAnchorClick(e: MouseEvent) {
            // 只关心左键、未按修饰键的点击
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const target = (e.target as HTMLElement | null)?.closest('a');
            if (!target) return;
            const href = target.getAttribute('href');
            if (!href) return;
            // 跳过外部链接、锚点、下载、新标签
            if (
                href.startsWith('http') ||
                href.startsWith('#') ||
                href.startsWith('mailto:') ||
                href.startsWith('tel:') ||
                target.target === '_blank' ||
                target.hasAttribute('download')
            )
                return;
            // 跳过当前页内部哈希链接
            const currentUrl = new URL(window.location.href);
            try {
                const targetUrl = new URL(href, currentUrl);
                if (
                    targetUrl.pathname === currentUrl.pathname &&
                    targetUrl.search === currentUrl.search
                ) {
                    return;
                }
            } catch {}

            startProgress();
        }

        function onFormSubmit(e: SubmitEvent) {
            const form = e.target as HTMLFormElement | null;
            if (!form) return;
            // 跳过明确标记不要进度条的表单
            if (form.dataset.noProgress === 'true') return;
            startProgress();
        }

        document.addEventListener('click', onAnchorClick, true);
        document.addEventListener('submit', onFormSubmit, true);
        return () => {
            document.removeEventListener('click', onAnchorClick, true);
            document.removeEventListener('submit', onFormSubmit, true);
        };
    }, []);

    // 启动进度:0 → 80 ease
    function startProgress() {
        setVisible(true);
        setProgress(15);
        // 模拟"开始 → 80%"的爬升
        let p = 15;
        const interval = setInterval(() => {
            p = p + (80 - p) * 0.12; // 渐近 80
            setProgress(Math.min(p, 80));
            if (p > 79.5) clearInterval(interval);
        }, 80);
    }

    if (!visible && progress === 0) return null;

    return (
        <div
            className="fixed top-0 left-0 right-0 z-[100] pointer-events-none"
            style={{ height: '2.5px' }}
        >
            <div
                className="h-full"
                style={{
                    width: `${progress}%`,
                    background:
                        'linear-gradient(to right, var(--color-forest), var(--color-forest-mid), var(--color-champagne))',
                    transition: progress === 100 ? 'width 0.15s ease-out' : 'width 0.35s cubic-bezier(0.4,0,0.2,1)',
                    boxShadow: '0 0 8px rgba(16, 185, 129, 0.4)',
                    opacity: progress === 100 ? 0 : 1,
                }}
            />
        </div>
    );
}
