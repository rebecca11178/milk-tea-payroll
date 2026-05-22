import type { Metadata, Viewport } from 'next';
import { redirect } from 'next/navigation';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { createClient } from '@/lib/supabase/server';
import { getCachedUserContext } from '@/lib/user-cache';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { TopNav } from './_components/TopNav';
import { WorkReminder } from './_components/WorkReminder';
import { NavProgress } from './_components/NavProgress';
import { IdleLogout } from './_components/IdleLogout';
import { DeviceTakenModal } from './_components/DeviceTakenModal';
import { ServiceWorkerRegister } from './_components/ServiceWorkerRegister';

const inter = Inter({
    subsets: ['latin'],
    variable: '--font-inter',
    display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
    subsets: ['latin'],
    variable: '--font-jetbrains',
    display: 'swap',
});

export const metadata: Metadata = {
    title: '暴富奶茶店工资管理系统',
    description: '奶茶店多店工资管理系统 · 7 店 1 老板',
    applicationName: '暴富',
    // iOS Safari "添加到主屏幕"后变成 standalone app 的关键元数据
    appleWebApp: {
        capable: true, // 全屏模式
        title: '暴富', // 桌面图标下方文字
        statusBarStyle: 'default', // 浅色顶栏(深色文字)
    },
    formatDetection: {
        telephone: false, // iOS 别自动把数字识别成可点的电话号
    },
    // PWA 安装相关
    manifest: '/manifest.webmanifest',
};

// 关键:viewportFit: 'cover' 让 env(safe-area-inset-*) 生效 — 给 iOS 刘海/底部 home indicator 让位
export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,
    viewportFit: 'cover',
    themeColor: [
        { media: '(prefers-color-scheme: light)', color: '#FAFAF7' },
        { media: '(prefers-color-scheme: dark)', color: '#0A1410' },
    ],
};

// 主题初始化:在 React hydrate 前读 localStorage,避免闪烁
const themeInit = `
(function() {
    try {
        var t = localStorage.getItem('baofu-theme');
        if (t === 'dark') document.documentElement.classList.add('dark');
    } catch (e) {}
})();
`;

export default async function RootLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    // 全局拉一次用户信息(用 cache() 复用 → 各 page/组件再调也只查一次)
    const { role, name, deviceMismatch } = await getCachedUserContext();

    // 设备被挤掉 → 渲染纯净模态框页(不含子页面,即不会泄漏数据)
    // 注意:这里不在 server-side 调 signOut,否则页面级 redirect('/login') 会抢先生效,
    //      用户看不到模态框就直接跳走了。signOut 由 modal 内部通过 server action 触发。
    if (deviceMismatch) {
        return (
            <html
                lang="zh-CN"
                className={`h-full antialiased ${inter.variable} ${jetbrainsMono.variable}`}
                suppressHydrationWarning
            >
                <head>
                    <script dangerouslySetInnerHTML={{ __html: themeInit }} />
                </head>
                <body
                    className="min-h-full"
                    style={{ backgroundColor: 'var(--color-bg-page)' }}
                >
                    <DeviceTakenModal />
                </body>
            </html>
        );
    }

    let pendingCount = 0;

    if (role === 'boss') {
        // 老板待审店数 — 只查这一次,不算关键路径阻塞;失败也无所谓
        try {
            const supabase = await createClient();
            const { data: pending } = await supabase
                .from('payroll_entries')
                .select('period_id, store_id')
                .eq('status', 'submitted');
            const keys = new Set(
                (pending ?? []).map((e) => `${e.period_id}|${e.store_id}`),
            );
            pendingCount = keys.size;
        } catch {
            // 静默 fallback,UI 显示 0 不影响主流程
            pendingCount = 0;
        }
    }

    async function signOutAction() {
        'use server';
        const supabase = await createClient();
        await supabase.auth.signOut();
        const ck = await cookies();
        ck.delete('baofu_device');
        redirect('/login');
    }

    return (
        <html
            lang="zh-CN"
            className={`h-full antialiased ${inter.variable} ${jetbrainsMono.variable}`}
            suppressHydrationWarning
        >
            <head>
                <script dangerouslySetInnerHTML={{ __html: themeInit }} />
                {/* iOS PWA 启动屏 — 不同设备尺寸通过 media query 选最合适的 */}
                {/* iPhone 12/13/14/15 (1170x2532) · 14/15 Pro Max (1290x2796) */}
                <link
                    rel="apple-touch-startup-image"
                    media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3)"
                    href="/apple-splash/1179x2556"
                />
                <link
                    rel="apple-touch-startup-image"
                    media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)"
                    href="/apple-splash/1290x2796"
                />
                {/* iPhone X/XS/11 Pro/12 mini (1125x2436) */}
                <link
                    rel="apple-touch-startup-image"
                    media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3)"
                    href="/apple-splash/1125x2436"
                />
                {/* iPhone XR/11 (828x1792) */}
                <link
                    rel="apple-touch-startup-image"
                    media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2)"
                    href="/apple-splash/828x1792"
                />
                {/* iPhone SE / 8 (750x1334) */}
                <link
                    rel="apple-touch-startup-image"
                    media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2)"
                    href="/apple-splash/750x1334"
                />
                {/* iPad Pro 11 (1668x2388) */}
                <link
                    rel="apple-touch-startup-image"
                    media="(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2)"
                    href="/apple-splash/1668x2388"
                />
                {/* iPad (1536x2048) */}
                <link
                    rel="apple-touch-startup-image"
                    media="(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2)"
                    href="/apple-splash/1536x2048"
                />
            </head>
            <body className="min-h-full text-ink">
                <Suspense fallback={null}>
                    <NavProgress />
                </Suspense>
                <ServiceWorkerRegister />
                <TopNav
                    role={role}
                    name={name}
                    pendingCount={pendingCount}
                    signOutAction={signOutAction}
                />
                <WorkReminder role={role} />
                <IdleLogout role={role} />
                {children}
            </body>
        </html>
    );
}
