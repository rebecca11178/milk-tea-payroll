import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { BulkRotateBox } from './_components/BulkRotateBox';
import { PasswordReveal } from './_components/PasswordReveal';

type ManagerRow = {
    id: string;
    name: string;
    store_id: string | null;
    is_active: boolean;
    current_password: string | null;
    stores: { name: string; full_name: string | null } | null;
};

export default async function ManagersPage({
    searchParams,
}: {
    searchParams: Promise<{ err?: string }>;
}) {
    const sp = await searchParams;
    const supabase = await createClient();

    // 鉴权 + boss-only
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');
    const { data: me } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();
    if (me?.role !== 'boss') redirect('/');

    const { data: managers } = await supabase
        .from('users')
        .select('id, name, store_id, is_active, current_password, stores(name, full_name)')
        .eq('role', 'manager')
        .order('name');

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-5xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                <header className="mb-8">
                    <Link
                        href="/"
                        className="text-[11px] uppercase tracking-[0.3em] font-mono hover:opacity-70 transition"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        ← Home
                    </Link>
                    <div
                        className="text-[10px] uppercase tracking-[0.4em] font-mono mt-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Manager Accounts
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            店长账号管理
                        </h1>
                        <div
                            className="h-px flex-1 mb-2"
                            style={{ background: 'var(--color-border-strong)' }}
                        />
                    </div>
                </header>

                {sp.err && (
                    <div
                        className="rounded-[12px] p-4 mb-6 text-sm flex items-center gap-2"
                        style={{
                            backgroundColor: 'rgba(252, 165, 165, 0.15)',
                            color: '#B91C1C',
                            border: '1px solid rgba(252, 165, 165, 0.3)',
                        }}
                    >
                        <span className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                            ERR
                        </span>
                        {sp.err}
                    </div>
                )}

                {/* 月度密码轮换 */}
                {managers && managers.length > 0 && (
                    <BulkRotateBox
                        activeCount={managers.filter((m) => m.is_active).length}
                    />
                )}

                <div
                    className="text-xs mb-6 font-mono"
                    style={{ color: 'var(--color-text-dim)' }}
                >
                    · 新建店长账号请去{' '}
                    <Link
                        href="/admin/stores"
                        className="hover:underline"
                        style={{ color: 'var(--color-forest-mid)' }}
                    >
                        门店管理
                    </Link>{' '}
                    — 新建门店时一并配店长
                </div>

                {/* 已有店长 */}
                <section>
                    <div className="flex items-baseline justify-between mb-4">
                        <h2
                            className="text-sm font-semibold"
                            style={{ color: 'var(--color-text-strong)' }}
                        >
                            已有店长
                        </h2>
                        <span
                            className="text-[10px] uppercase tracking-[0.3em] font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / {managers?.length ?? 0} Records
                        </span>
                    </div>
                    {!managers || managers.length === 0 ? (
                        <div
                            className="rounded-[16px] p-8 text-center text-sm"
                            style={{
                                backgroundColor: 'var(--color-bg-surface)',
                                border: '1px solid var(--color-border-soft)',
                                color: 'var(--color-text-dim)',
                            }}
                        >
                            还没有店长账号
                        </div>
                    ) : (
                        <div
                            className="rounded-[16px] overflow-x-auto"
                            style={{
                                backgroundColor: 'var(--color-bg-surface)',
                                border: '1px solid var(--color-border-soft)',
                            }}
                        >
                            <table className="w-full text-sm min-w-[720px]">
                                <thead
                                    className="text-[10px] uppercase tracking-[0.2em] font-mono"
                                    style={{
                                        backgroundColor: 'var(--color-bg-subtle)',
                                        color: 'var(--color-text-faint)',
                                    }}
                                >
                                    <tr>
                                        <th className="text-left px-4 py-3">显示名</th>
                                        <th className="text-left px-4 py-3">门店</th>
                                        <th className="text-left px-4 py-3">状态</th>
                                        <th className="text-left px-4 py-3">现存密码</th>
                                        <th className="text-right px-4 py-3">操作</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(managers as unknown as ManagerRow[]).map((m) => (
                                        <tr
                                            key={m.id}
                                            className="border-t border-line hover:bg-brand-mist/40 transition"
                                        >
                                            <td className="px-4 py-3 font-medium text-brand-ink">
                                                {m.name}
                                            </td>
                                            <td className="px-4 py-3">
                                                {m.stores?.name ?? (
                                                    <span className="text-muted">— 未分配 —</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                {m.is_active ? (
                                                    <span className="text-brand-deep">● 启用</span>
                                                ) : (
                                                    <span className="text-muted">○ 停用</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <PasswordReveal password={m.current_password} />
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Link
                                                    href={`/admin/managers/${m.id}/password`}
                                                    className="text-xs text-brand-deep hover:underline"
                                                >
                                                    🔑 改密码
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
