import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createStoreAction } from './actions';

const fieldCls =
    'w-full px-3 py-2 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition bg-white text-sm';

export default async function StoresAdminPage({
    searchParams,
}: {
    searchParams: Promise<{ saved?: string; err?: string }>;
}) {
    const sp = await searchParams;
    const supabase = await createClient();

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

    const { data: stores } = await supabase
        .from('stores')
        .select('*')
        .order('sort_order');

    // 拉店长信息(每店一个)
    const { data: managers } = await supabase
        .from('users')
        .select('name, store_id, is_active')
        .eq('role', 'manager');
    const managerByStore = new Map<string, string>();
    for (const m of managers ?? []) {
        if (m.store_id && m.is_active) managerByStore.set(m.store_id, m.name);
    }

    const nextSort = (stores ?? []).reduce((m, s) => Math.max(m, s.sort_order), 0) + 1;
    const activeCount = (stores ?? []).filter((s) => s.is_active).length;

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
                        / Stores Management
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            门店管理
                        </h1>
                        <div
                            className="h-px flex-1 mb-2"
                            style={{ background: 'var(--color-border-strong)' }}
                        />
                    </div>
                    <p
                        className="text-xs mt-2"
                        style={{ color: 'var(--color-text-dim)' }}
                    >
                        添加新店 · 改单价 · 调全勤奖 · 暂停门店
                    </p>
                </header>

                {sp.saved && (
                    <div
                        className="rounded-[12px] p-4 mb-6 text-sm flex items-center gap-2"
                        style={{
                            backgroundColor: 'rgba(4, 120, 87, 0.08)',
                            border: '1px solid rgba(4, 120, 87, 0.25)',
                            color: 'var(--color-forest)',
                        }}
                    >
                        <span className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                            OK
                        </span>
                        {sp.saved}
                    </div>
                )}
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

                {/* 新建 */}
                <section
                    className="rounded-[16px] p-6 mb-8"
                    style={{
                        backgroundColor: 'var(--color-bg-surface)',
                        border: '1px solid var(--color-border-soft)',
                        boxShadow: 'var(--shadow-soft)',
                    }}
                >
                    <div
                        className="text-[10px] uppercase tracking-[0.3em] font-mono mb-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Create New
                    </div>
                    <h2
                        className="text-lg font-semibold mb-4"
                        style={{ color: 'var(--color-text-strong)' }}
                    >
                        新建门店
                    </h2>
                    <form action={createStoreAction} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Field label="简称 *">
                                <input
                                    type="text"
                                    name="name"
                                    required
                                    placeholder="如:体育中心"
                                    className={fieldCls}
                                />
                            </Field>
                            <Field label="全称(选填)">
                                <input
                                    type="text"
                                    name="full_name"
                                    placeholder="如:体育中心广场"
                                    className={fieldCls}
                                />
                            </Field>
                            <Field label="加班单价 (¥/h)">
                                <input
                                    type="number"
                                    name="overtime_rate"
                                    step="0.5"
                                    defaultValue="17"
                                    className={`${fieldCls} font-num`}
                                />
                            </Field>
                            <Field label="全勤奖 (¥)">
                                <input
                                    type="number"
                                    name="full_attendance_bonus"
                                    step="1"
                                    defaultValue="300"
                                    className={`${fieldCls} font-num`}
                                />
                            </Field>
                            <Field label="排序(数字越小越靠前)">
                                <input
                                    type="number"
                                    name="sort_order"
                                    defaultValue={String(nextSort)}
                                    className={`${fieldCls} font-num`}
                                />
                            </Field>
                            <input type="hidden" name="is_active" value="true" />
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                type="submit"
                                className="font-medium py-2.5 px-6 rounded-[8px] text-sm transition hover:opacity-90"
                                style={{
                                    backgroundColor: 'var(--color-forest)',
                                    color: '#FAFAF7',
                                }}
                            >
                                建店 →
                            </button>
                            <p
                                className="text-xs"
                                style={{ color: 'var(--color-text-dim)' }}
                            >
                                建好后到「店长账号」页给新店分配店长
                            </p>
                        </div>
                    </form>
                </section>

                {/* 列表 */}
                <section>
                    <div className="flex items-baseline justify-between mb-4">
                        <h2
                            className="text-sm font-semibold"
                            style={{ color: 'var(--color-text-strong)' }}
                        >
                            已有门店
                        </h2>
                        <span
                            className="text-[10px] uppercase tracking-[0.3em] font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / {stores?.length ?? 0} Total · {activeCount} Active
                        </span>
                    </div>
                    {!stores || stores.length === 0 ? (
                        <div
                            className="rounded-[16px] p-8 text-center text-sm"
                            style={{
                                backgroundColor: 'var(--color-bg-surface)',
                                border: '1px solid var(--color-border-soft)',
                                color: 'var(--color-text-dim)',
                            }}
                        >
                            还没建店
                        </div>
                    ) : (
                        <div
                            className="rounded-[16px] overflow-hidden"
                            style={{
                                backgroundColor: 'var(--color-bg-surface)',
                                border: '1px solid var(--color-border-soft)',
                            }}
                        >
                            <div
                                className="hidden md:grid grid-cols-[80px_1fr_1fr_100px_90px_90px_60px_60px] gap-3 px-4 py-3 text-[10px] font-mono uppercase tracking-[0.2em]"
                                style={{
                                    backgroundColor: 'var(--color-bg-subtle)',
                                    color: 'var(--color-text-faint)',
                                    borderBottom: '1px solid var(--color-border-soft)',
                                }}
                            >
                                <div>排序</div>
                                <div>简称 / 全称</div>
                                <div>店长</div>
                                <div className="text-right">加班单价</div>
                                <div className="text-right">全勤奖</div>
                                <div>状态</div>
                                <div></div>
                                <div></div>
                            </div>
                            {stores.map((s) => (
                                <div
                                    key={s.id}
                                    className="grid grid-cols-2 md:grid-cols-[80px_1fr_1fr_100px_90px_90px_60px_60px] gap-3 px-4 py-3 border-t border-line items-center hover:bg-brand-mist/40 transition"
                                >
                                    <div className="text-sm text-muted font-num hidden md:block">
                                        {s.sort_order}
                                    </div>
                                    <div>
                                        <div className="font-medium text-brand-ink">
                                            🧋 {s.name}
                                        </div>
                                        <div className="text-xs text-muted">
                                            {s.full_name ?? '—'}
                                        </div>
                                    </div>
                                    <div className="text-sm text-muted">
                                        {managerByStore.get(s.id) ?? (
                                            <span className="text-peach">未分配</span>
                                        )}
                                    </div>
                                    <div className="text-right text-sm font-num hidden md:block">
                                        ¥{s.overtime_rate}/h
                                    </div>
                                    <div className="text-right text-sm font-num hidden md:block">
                                        ¥{s.full_attendance_bonus}
                                    </div>
                                    <div>
                                        {s.is_active ? (
                                            <span className="text-xs text-brand-deep">
                                                ● 启用
                                            </span>
                                        ) : (
                                            <span className="text-xs text-muted">○ 停用</span>
                                        )}
                                    </div>
                                    <div className="md:text-right">
                                        <Link
                                            href={`/admin/stores/${s.id}/edit`}
                                            className="text-xs text-brand-deep hover:underline"
                                        >
                                            编辑
                                        </Link>
                                    </div>
                                    <div className="md:text-right">
                                        <Link
                                            href={`/stores/${s.id}`}
                                            className="text-xs text-muted hover:text-brand-deep"
                                        >
                                            详情
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <label className="block">
            <span className="block text-xs text-muted mb-1">{label}</span>
            {children}
        </label>
    );
}
