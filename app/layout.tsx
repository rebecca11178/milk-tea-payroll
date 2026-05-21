import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import './globals.css';
import { createClient } from '@/lib/supabase/server';
import { TopNav } from './_components/TopNav';

export const metadata: Metadata = {
    title: '暴富奶茶店工资管理系统',
    description: '小奶茶工资系统 🌱',
};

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
        <html lang="zh-CN" className="h-full antialiased">
            <body className="min-h-full text-ink">
                <TopNav
                    role={role}
                    name={name}
                    pendingCount={pendingCount}
                    signOutAction={signOutAction}
                />
                {children}
            </body>
        </html>
    );
}
