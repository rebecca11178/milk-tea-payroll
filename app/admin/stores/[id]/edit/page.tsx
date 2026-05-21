import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { updateStoreAction, deleteStoreAction } from '../../actions';

const fieldCls =
    'w-full px-3 py-2 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition bg-white text-sm';

export default async function EditStorePage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ err?: string }>;
}) {
    const { id } = await params;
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

    const { data: store } = await supabase
        .from('stores')
        .select('*')
        .eq('id', id)
        .single();
    if (!store) notFound();

    // 顺手统计:这家店有多少条工资条 + 现任店长
    const { count: entryCount } = await supabase
        .from('payroll_entries')
        .select('*', { count: 'exact', head: true })
        .eq('store_id', id);

    const { data: manager } = await supabase
        .from('users')
        .select('name, is_active')
        .eq('store_id', id)
        .eq('role', 'manager')
        .maybeSingle();

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-3xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                <header className="mb-8">
                    <Link
                        href="/admin/stores"
                        className="text-[11px] uppercase tracking-[0.3em] font-mono hover:opacity-70 transition"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        ← Stores
                    </Link>
                    <div
                        className="text-[10px] uppercase tracking-[0.4em] font-mono mt-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Edit Store
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold flex items-baseline gap-3"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            <span className="text-2xl">🧋</span>
                            {store.name}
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

                {/* 当前情况 */}
                <section className="bg-white rounded-bubble shadow-leaf-sm p-5 mb-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                        <div className="text-xs text-muted">现任店长</div>
                        <div className="text-brand-ink font-medium mt-1">
                            {manager?.name ?? '—'}
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-muted">历史工资条</div>
                        <div className="text-brand-ink font-medium mt-1 font-num">
                            {entryCount ?? 0} 条
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-muted">创建时间</div>
                        <div className="text-brand-ink mt-1 text-xs">
                            {new Date(store.created_at).toLocaleDateString('zh-CN')}
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-muted">当前状态</div>
                        <div className="mt-1">
                            {store.is_active ? (
                                <span className="text-xs text-brand-deep">● 启用</span>
                            ) : (
                                <span className="text-xs text-muted">○ 停用</span>
                            )}
                        </div>
                    </div>
                </section>

                {/* 表单 */}
                <section className="bg-white rounded-bubble shadow-leaf p-6">
                    <form action={updateStoreAction} className="space-y-5">
                        <input type="hidden" name="store_id" value={store.id} />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Field label="简称 *">
                                <input
                                    type="text"
                                    name="name"
                                    required
                                    defaultValue={store.name}
                                    className={fieldCls}
                                />
                            </Field>
                            <Field label="全称">
                                <input
                                    type="text"
                                    name="full_name"
                                    defaultValue={store.full_name ?? ''}
                                    className={fieldCls}
                                />
                            </Field>
                            <Field label="加班单价 (¥/h)">
                                <input
                                    type="number"
                                    name="overtime_rate"
                                    step="0.5"
                                    defaultValue={store.overtime_rate}
                                    className={`${fieldCls} font-num`}
                                />
                            </Field>
                            <Field label="全勤奖 (¥)">
                                <input
                                    type="number"
                                    name="full_attendance_bonus"
                                    step="1"
                                    defaultValue={store.full_attendance_bonus}
                                    className={`${fieldCls} font-num`}
                                />
                            </Field>
                            <Field label="排序">
                                <input
                                    type="number"
                                    name="sort_order"
                                    defaultValue={store.sort_order}
                                    className={`${fieldCls} font-num`}
                                />
                            </Field>
                            <Field label="状态">
                                <select
                                    name="is_active"
                                    defaultValue={store.is_active ? 'true' : 'false'}
                                    className={fieldCls}
                                >
                                    <option value="true">● 启用</option>
                                    <option value="false">○ 停用(不出现在批量导出 / 店长不能填报)</option>
                                </select>
                            </Field>
                        </div>

                        <div className="bg-brand-mist/40 rounded-soft p-3 text-xs text-muted">
                            <b className="text-brand-ink">改加班单价 / 全勤奖的注意</b>:
                            只影响**之后新填报**的工资。已经存在的历史条目用的是当时的单价/奖金,不会自动重算。
                        </div>

                        <div className="flex gap-3">
                            <button
                                type="submit"
                                className="bg-brand hover:bg-brand-deep text-white font-medium py-2.5 px-6 rounded-soft shadow-leaf transition"
                            >
                                保存 ✨
                            </button>
                            <Link
                                href="/admin/stores"
                                className="bg-white border border-line hover:bg-brand-mist text-muted font-medium py-2.5 px-6 rounded-soft transition"
                            >
                                取消
                            </Link>
                        </div>
                    </form>
                </section>

                {/* 危险区域:删除门店 */}
                <section className="bg-strawberry/10 border border-strawberry/40 rounded-bubble p-5 mt-8">
                    <h2 className="text-base font-semibold text-red-700 mb-2">
                        ⚠️ 危险操作
                    </h2>
                    <p className="text-sm text-ink mb-3">
                        删除这家门店 · <b>{store.name}</b>
                        {(entryCount ?? 0) > 0 ? (
                            <span className="text-red-700">
                                {' '}— 已有 {entryCount} 条历史工资条,
                                <b>不能硬删</b>。如果不想用了,把上面的"状态"改成"停用"即可,数据保留。
                            </span>
                        ) : (
                            <span className="text-muted">
                                {' '}— 本店没有任何工资条历史,可以彻底删除。
                                <br />
                                删除后:本店关联的店长账号会被自动停用,该店长 store_id 清空。
                            </span>
                        )}
                    </p>

                    {(entryCount ?? 0) === 0 && (
                        <form action={deleteStoreAction} className="space-y-3">
                            <input type="hidden" name="store_id" value={store.id} />
                            <label className="flex items-start gap-2 text-sm cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="confirm"
                                    value="yes"
                                    required
                                    className="mt-0.5 accent-strawberry"
                                />
                                <span>
                                    我确认要永久删除门店 <b>{store.name}</b>(无法撤销)
                                </span>
                            </label>
                            <button
                                type="submit"
                                className="bg-strawberry hover:bg-red-400 text-white font-medium py-2 px-5 rounded-soft transition text-sm"
                            >
                                🗑 删除此店
                            </button>
                        </form>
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
