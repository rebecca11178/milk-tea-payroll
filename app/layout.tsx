import type { Metadata, Viewport } from 'next';
import { redirect } from 'next/navigation';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { createClient } from '@/lib/supabase/server';
import { TopNav } from './_components/TopNav';
import { WorkReminder } from './_components/WorkReminder';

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
    description: '工资管理系统',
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
    // 全局拉一次用户信息(给 TopNav 用)
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    let role: 'boss' | 'manager' | null = null;
    let name: string | null = null;
    let pendingCount = 0;

    if (user) {
        const { data: profile } = await supabase
            .from('users')
            .select('name, role')
            .eq('id', user.id)
            .single();
        role = (profile?.role as 'boss' | 'manager') ?? null;
        name = profile?.name ?? null;

        // 老板待审店数
        if (role === 'boss') {
            const { data: pending } = await supabase
                .from('payroll_entries')
                .select('period_id, store_id')
                .eq('status', 'submitted');
            const keys = new Set(
                (pending ?? []).map((e) => `${e.period_id}|${e.store_id}`),
            );
            pendingCount = keys.size;
        }
    }

    async function signOutAction() {
        'use server';
        const supabase = await createClient();
        await supabase.auth.signOut();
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
            </head>
            <body className="min-h-full text-ink">
                <TopNav
                    role={role}
                    name={name}
                    pendingCount={pendingCount}
                    signOutAction={signOutAction}
                />
                <WorkReminder role={role} />
                {children}
            </body>
        </html>
    );
}
