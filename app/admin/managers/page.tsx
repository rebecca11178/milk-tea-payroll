import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createManager } from './actions';
import { BulkRotateBox } from './_components/BulkRotateBox';

type ManagerRow = {
    id: string;
    name: string;
    store_id: string | null;
    is_active: boolean;
    stores: { name: string; full_name: string | null } | null;
};

export default async function ManagersPage({
    searchParams,
}: {
    searchParams: Promise<{ created?: string; err?: string }>;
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
        .select('id, name, store_id, is_active, stores(name, full_name)')
        .eq('role', 'manager')
        .order('name');

    const { data: stores } = await supabase
        .from('stores')
        .select('id, name, full_name, sort_order')
        .order('sort_order');

    const assigned = new Set(
        (managers ?? [])
            .filter((m) => m.is_active)
            .map((m) => m.store_id)
            .filter(Boolean) as string[],
    );
    const availableStores = (stores ?? []).filter((s) => !assigned.has(s.id));

    return (
        <main className="min-h-screen px-4 py-8 md:px-8">
            <div className="max-w-5xl mx-auto animate-bubble-pop">
                <header className="mb-8">
                    <Link
                        href="/"
                        className="text-sm text-muted hover:text-brand-deep transition"
                    >
                        ← 返回首页
                    </Link>
                    <h1 className="text-2xl font-bold text-brand-ink mt-1">
                        店长账号管理
                    </h1>
                </header>

                {sp.created && (
                    <div className="bg-brand-soft border border-brand text-brand-ink rounded-soft p-4 mb-6 animate-bubble-pop">
                        ✅ 已创建店长账号:<b>{sp.created}</b>。系统已用随机临时密码激活;现在去该店长那一行点 <b>🔑 改密码</b> 给他设密码。
                    </div>
                )}
                {sp.err && (
                    <div className="bg-strawberry/20 text-red-700 rounded-soft p-4 mb-6 animate-wiggle">
                        ❌ {sp.err}
                    </div>
                )}

                {/* 月度密码轮换 */}
                {managers && managers.length > 0 && (
                    <BulkRotateBox
                        activeCount={managers.filter((m) => m.is_active).length}
                    />
                )}

                {/* 新建表单 */}
                <section className="bg-white rounded-bubble shadow-leaf p-6 mb-8">
                    <h2 className="text-lg font-semibold text-brand-ink mb-4">
                        + 新建店长账号
                    </h2>
                    {availableStores.length === 0 ? (
                        <p className="text-muted">
                            🎉 所有 {stores?.length ?? 0} 家门店都已配店长
                        </p>
                    ) : (
                        <form action={createManager} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-brand-ink mb-1">
                                        邮箱
                                    </label>
                                    <input
                                        type="email"
                                        name="email"
                                        required
                                        placeholder="XingHu@66888.com"
                                        className="w-full px-3 py-2 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-brand-ink mb-1">
                                        显示名
                                    </label>
                                    <input
                                        type="text"
                                        name="name"
                                        required
                                        placeholder="星湖店长"
                                        className="w-full px-3 py-2 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-brand-ink mb-1">
                                        门店
                                    </label>
                                    <select
                                        name="store_id"
                                        required
                                        defaultValue=""
                                        className="w-full px-3 py-2 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition bg-white"
                                    >
                                        <option value="" disabled>
                                            -- 选门店 --
                                        </option>
                                        {availableStores.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} · {s.full_name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <button
                                type="submit"
                                className="bg-brand hover:bg-brand-deep text-white font-medium py-2 px-6 rounded-soft shadow-leaf transition"
                            >
                                创建账号
                            </button>
                            <p className="text-xs text-muted">
                                系统会自动用一个随机临时密码创建账号。创建后请去 Supabase
                                后台手动重置成你想要的密码。
                            </p>
                        </form>
                    )}
                </section>

                {/* 已有店长 */}
                <section>
                    <h2 className="text-lg font-semibold text-brand-ink mb-3">
                        已有店长({managers?.length ?? 0})
                    </h2>
                    {!managers || managers.length === 0 ? (
                        <div className="bg-white rounded-bubble shadow-leaf-sm p-8 text-center text-muted">
                            还没有店长账号,在上面建第一个吧 🌱
                        </div>
                    ) : (
                        <div className="bg-white rounded-bubble shadow-leaf-sm overflow-hidden">
                            <table className="w-full text-sm">
                                <thead className="bg-brand-mist text-brand-ink">
                                    <tr>
                                        <th className="text-left px-4 py-3">显示名</th>
                                        <th className="text-left px-4 py-3">门店</th>
                                        <th className="text-left px-4 py-3">状态</th>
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
