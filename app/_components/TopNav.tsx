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
import { ThemeToggle } from './ThemeToggle';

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
        <header
            className="sticky top-0 z-30 backdrop-blur-md"
            style={{
                backgroundColor: 'rgba(250, 250, 247, 0.85)',
                borderBottom: '1px solid var(--color-border-soft)',
            }}
        >
            <div className="max-w-7xl mx-auto px-4 md:px-8 h-14 flex items-center justify-between">
                <Link href="/" className="flex items-center gap-2.5 hover:opacity-90 transition">
                    <span className="text-xl">🧋</span>
                    <span
                        className="hidden sm:inline text-sm md:text-[15px] font-semibold tracking-tight"
                        style={{ color: 'var(--color-text-strong)' }}
                    >
                        <GoldText variant="mute">暴富</GoldText>
                        <span style={{ color: 'var(--color-text-mid)', fontWeight: 400 }}>
                            {' '}奶茶店 · 工资管理
                        </span>
                    </span>
                </Link>

                <div className="flex items-center gap-1">
                    <ThemeToggle />
                    <div ref={ref} className="relative">
                        <button
                            type="button"
                            onClick={() => setOpen(!open)}
                            className="p-2 rounded-[8px] transition relative"
                            style={{ color: 'var(--color-text-mid)' }}
                            aria-label="菜单"
                        >
                            {open ? <X size={20} /> : <Menu size={20} />}
                            {!open && pendingCount > 0 && (
                                <span
                                    className="absolute -top-0.5 -right-0.5 text-[10px] font-bold rounded-full px-1.5 min-w-[18px] text-center"
                                    style={{
                                        backgroundColor: 'var(--color-champagne-deep)',
                                        color: '#FAFAF7',
                                    }}
                                >
                                    {pendingCount}
                                </span>
                            )}
                        </button>

                        {open && (
                            <div
                                className="absolute top-full right-0 mt-2 w-64 rounded-[16px] py-2 overflow-hidden animate-[fadeIn_0.15s_ease-out]"
                                style={{
                                    backgroundColor: 'var(--color-bg-surface)',
                                    border: '1px solid var(--color-border-soft)',
                                    boxShadow: 'var(--shadow-elevated)',
                                }}
                            >
                                {/* 身份卡 */}
                                <div
                                    className="px-4 py-3"
                                    style={{
                                        borderBottom: '1px solid var(--color-border-soft)',
                                        backgroundColor: 'var(--color-bg-subtle)',
                                    }}
                                >
                                    <div
                                        className="text-[9px] uppercase tracking-[0.3em] font-mono"
                                        style={{ color: 'var(--color-text-faint)' }}
                                    >
                                        / Account
                                    </div>
                                    <div
                                        className="text-sm font-medium mt-1 flex items-center gap-2"
                                        style={{ color: 'var(--color-text-strong)' }}
                                    >
                                        {name ?? ''}
                                        <span
                                            className="text-[10px] px-2 py-0.5 rounded-[4px] font-mono uppercase tracking-wider"
                                            style={{
                                                backgroundColor: 'var(--color-forest)',
                                                color: '#FAFAF7',
                                            }}
                                        >
                                            {role === 'boss' ? 'Boss' : 'Manager'}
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
                                                className="flex items-center gap-3 px-4 py-2.5 transition text-sm"
                                                style={
                                                    active
                                                        ? {
                                                              backgroundColor: 'var(--color-bg-subtle)',
                                                              color: 'var(--color-forest)',
                                                              fontWeight: 600,
                                                              borderLeft: '2px solid var(--color-forest)',
                                                          }
                                                        : { color: 'var(--color-text-mid)' }
                                                }
                                            >
                                                <Icon size={15} />
                                                <span className="flex-1">{item.label}</span>
                                                {item.badge && item.badge > 0 ? (
                                                    <span
                                                        className="text-[10px] font-bold rounded-full px-1.5 min-w-[18px] text-center font-mono"
                                                        style={{
                                                            backgroundColor:
                                                                'var(--color-champagne-deep)',
                                                            color: '#FAFAF7',
                                                        }}
                                                    >
                                                        {item.badge}
                                                    </span>
                                                ) : null}
                                            </Link>
                                        );
                                    })}
                                </nav>

                                {/* 登出 */}
                                <div
                                    className="border-t py-1"
                                    style={{ borderColor: 'var(--color-border-soft)' }}
                                >
                                    <form action={signOutAction}>
                                        <button
                                            type="submit"
                                            className="flex items-center gap-3 w-full px-4 py-2.5 transition text-sm"
                                            style={{ color: '#B91C1C' }}
                                        >
                                            <LogOut size={15} />
                                            <span>登出 · Sign Out</span>
                                        </button>
                                    </form>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </header>
    );
}
