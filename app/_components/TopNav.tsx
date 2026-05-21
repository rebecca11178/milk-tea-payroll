'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    Menu,
    X,
    Home,
    ClipboardList,
    Users,
    Store,
    FileText,
    LogOut,
    ScrollText,
    Calculator,
    BarChart3,
} from 'lucide-react';
import { GoldText } from './GoldText';

type Role = 'boss' | 'manager' | null;

export function TopNav({
    role,
    name,
    pendingCount = 0,
    signOutAction,
}: {
    role: Role;
    name: string | null;
    pendingCount?: number;
    signOutAction: () => Promise<void>;
}) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const pathname = usePathname();

    // 点外面关闭
    useEffect(() => {
        function onClick(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        }
        if (open) document.addEventListener('mousedown', onClick);
        return () => document.removeEventListener('mousedown', onClick);
    }, [open]);

    // 切换路由关闭菜单
    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    // 没登录(/login 页)不显示
    if (!role) return null;

    type Item = { href: string; icon: typeof Home; label: string; badge?: number };
    const items: Item[] =
        role === 'boss'
            ? [
                  { href: '/', icon: Home, label: '首页' },
                  {
                      href: '/admin/review',
                      icon: ClipboardList,
                      label: '审核工作台',
                      badge: pendingCount,
                  },
                  { href: '/admin/profit', icon: Calculator, label: '利润 & 提成' },
                  { href: '/admin/analytics', icon: BarChart3, label: '利润分析' },
                  { href: '/admin/stores', icon: Store, label: '门店管理' },
                  { href: '/admin/managers', icon: Users, label: '店长账号' },
                  { href: '/admin/audit', icon: ScrollText, label: '操作日志' },
              ]
            : [
                  { href: '/', icon: Home, label: '首页' },
                  { href: '/entries', icon: FileText, label: '本月名册' },
              ];

    return (
        <header className="sticky top-0 z-30 bg-cream/90 backdrop-blur-md border-b border-line">
            <div className="max-w-7xl mx-auto px-4 md:px-8 h-14 flex items-center justify-between">
                <Link
                    href="/"
                    className="flex items-center gap-2 hover:opacity-90 transition"
                >
                    <span className="text-2xl">🧋</span>
                    <span className="hidden sm:inline font-bold text-brand-ink text-sm md:text-base">
                        <GoldText>暴富</GoldText>奶茶店工资管理系统
                    </span>
                </Link>

                <div ref={ref} className="relative">
                    <button
                        type="button"
                        onClick={() => setOpen(!open)}
                        className="p-2 rounded-soft hover:bg-brand-mist transition relative"
                        aria-label="菜单"
                    >
                        {open ? <X size={22} /> : <Menu size={22} />}
                        {!open && pendingCount > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 bg-peach text-white text-[10px] font-bold rounded-full px-1.5 min-w-[18px] text-center animate-bubble-pop">
                                {pendingCount}
                            </span>
                        )}
                    </button>

                    {open && (
                        <div className="absolute top-full right-0 mt-2 w-64 bg-white rounded-bubble shadow-leaf-xl border border-line py-2 animate-bubble-pop overflow-hidden">
                            {/* 身份卡 */}
                            <div className="px-4 py-3 border-b border-line bg-brand-mist/40">
                                <div className="text-[10px] text-muted uppercase tracking-wide">
                                    当前身份
                                </div>
                                <div className="text-sm font-medium text-brand-ink mt-0.5 flex items-center gap-2">
                                    {name ?? '小伙伴'}
                                    <span className="text-[10px] bg-brand text-white px-2 py-0.5 rounded-full">
                                        {role === 'boss' ? '老板' : '店长'}
                                    </span>
                                </div>
                            </div>

                            {/* 导航 */}
                            <nav className="py-1">
                                {items.map((item) => {
                                    const Icon = item.icon;
                                    const active = pathname === item.href;
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            className={`flex items-center gap-3 px-4 py-2.5 transition text-sm ${
                                                active
                                                    ? 'bg-gradient-to-r from-brand-soft to-blossom text-brand-ink font-medium border-l-2 border-brand'
                                                    : 'hover:bg-brand-mist'
                                            }`}
                                        >
                                            <Icon
                                                size={16}
                                                className={
                                                    active ? 'text-brand-deep' : 'text-muted'
                                                }
                                            />
                                            <span className="flex-1">{item.label}</span>
                                            {item.badge && item.badge > 0 ? (
                                                <span className="bg-peach text-white text-[10px] font-bold rounded-full px-1.5 min-w-[18px] text-center">
                                                    {item.badge}
                                                </span>
                                            ) : null}
                                        </Link>
                                    );
                                })}
                            </nav>

                            {/* 登出 */}
                            <div className="border-t border-line py-1">
                                <form action={signOutAction}>
                                    <button
                                        type="submit"
                                        className="flex items-center gap-3 w-full px-4 py-2.5 hover:bg-strawberry/15 transition text-sm text-strawberry"
                                    >
                                        <LogOut size={16} />
                                        <span>登出</span>
                                    </button>
                                </form>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
