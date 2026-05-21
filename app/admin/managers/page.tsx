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

                <div className="text-xs text-muted mb-4">
                    💡 新建店长账号请去 <Link href="/admin/stores" className="text-brand-deep hover:underline">门店管理</Link> — 新建门店时一并配店长。
                </div>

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
                        <div className="bg-white rounded-bubble shadow-leaf-sm overflow-x-auto">
                            <table className="w-full text-sm min-w-[720px]">
                                <thead className="bg-brand-mist text-brand-ink">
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
