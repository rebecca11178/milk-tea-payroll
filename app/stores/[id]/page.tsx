import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { hasBossEdit } from '@/lib/notes';

const fmtMoney = (v: number | string | null) =>
    `¥${Number(v ?? 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

type Entry = {
    id: string;
    employee_name: string;
    position: string;
    total_payable: number;
    net_pay: number;
    status: string;
    period_id: string;
    created_at: string;
    notes: string | null;
};

export default async function StoreDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    // Store (RLS 已经卡住店长访问别人店)
    const { data: store } = await supabase
        .from('stores')
        .select('id, name, full_name, overtime_rate, full_attendance_bonus, is_active')
        .eq('id', id)
        .single();
    if (!store) notFound();

    // 该店长
    const { data: manager } = await supabase
        .from('users')
        .select('name, is_active')
        .eq('store_id', id)
        .eq('role', 'manager')
        .maybeSingle();

    // 工资期
    const { data: periods } = await supabase
        .from('payroll_periods')
        .select('id, year_month, status, open_date, close_date')
        .order('year_month', { ascending: false });

    // 条目
    const { data: entries } = await supabase
        .from('payroll_entries')
        .select(
            'id, employee_name, position, total_payable, net_pay, status, period_id, created_at, notes',
        )
        .eq('store_id', id)
        .order('created_at', { ascending: false });

    const byPeriod = new Map<string, Entry[]>();
    for (const e of (entries ?? []) as Entry[]) {
        const arr = byPeriod.get(e.period_id) ?? [];
        arr.push(e);
        byPeriod.set(e.period_id, arr);
    }

    return (
        <main className="min-h-screen px-4 py-8 md:px-8">
            <div className="max-w-5xl mx-auto animate-bubble-pop">
                <div className="mb-6">
                    <Link
                        href="/"
                        className="text-sm text-muted hover:text-brand-deep transition"
                    >
                        ← 返回首页
                    </Link>
                    <h1 className="text-2xl font-bold text-brand-ink mt-1">
                        🏪 {store.name}
                    </h1>
                    <p className="text-sm text-muted">{store.full_name}</p>
                </div>

                {/* 门店参数 */}
                <section className="bg-white rounded-bubble shadow-leaf p-6 mb-8 grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Stat label="店长" value={manager?.name ?? '未分配'} />
                    <Stat label="加班单价" value={`¥${store.overtime_rate}/h`} />
                    <Stat label="全勤奖" value={`¥${store.full_attendance_bonus}`} />
                    <Stat label="累计提交" value={`${entries?.length ?? 0} 条`} />
                </section>

                {/* 按月分组 */}
                <section>
                    <h2 className="text-lg font-semibold text-brand-ink mb-3">
                        工资记录
                    </h2>
                    {(!periods || periods.length === 0) && (
                        <div className="bg-white rounded-bubble shadow-leaf-sm p-6 text-center text-muted">
                            还没有工资期
                        </div>
                    )}
                    {periods?.map((p) => {
                        const pe = byPeriod.get(p.id) ?? [];
                        const totalPayable = pe.reduce(
                            (sum, e) => sum + Number(e.total_payable),
                            0,
                        );
                        const totalNet = pe.reduce(
                            (sum, e) => sum + Number(e.net_pay),
                            0,
                        );
                        return (
                            <div
                                key={p.id}
                                className="bg-white rounded-bubble shadow-leaf-sm mb-4 overflow-hidden"
                            >
                                <div className="bg-brand-mist px-4 py-3 flex justify-between items-center flex-wrap gap-2">
                                    <div className="flex items-center gap-3">
                                        <span className="font-num font-bold text-brand-ink">
                                            {p.year_month}
                                        </span>
                                        <PeriodBadge status={p.status} />
                                    </div>
                                    <div className="text-xs text-muted">
                                        {pe.length} 条 · 应发 {fmtMoney(totalPayable)} · 实发{' '}
                                        <b className="text-brand-deep">{fmtMoney(totalNet)}</b>
                                    </div>
                                </div>
                                {pe.length === 0 ? (
                                    <div className="p-6 text-center text-muted text-sm">
                                        本月没有记录
                                    </div>
                                ) : (
                                    <table className="w-full text-sm">
                                        <thead className="bg-brand-mist/40 text-brand-ink">
                                            <tr>
                                                <th className="text-left px-4 py-2 font-medium">
                                                    员工
                                                </th>
                                                <th className="text-left px-4 py-2 font-medium">
                                                    岗位
                                                </th>
                                                <th className="text-right px-4 py-2 font-medium">
                                                    应付
                                                </th>
                                                <th className="text-right px-4 py-2 font-medium">
                                                    实发
                                                </th>
                                                <th className="text-left px-4 py-2 font-medium">
                                                    状态
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pe.map((e) => (
                                                <tr
                                                    key={e.id}
                                                    className="border-t border-line hover:bg-brand-mist/30 transition"
                                                >
                                                    <td className="px-4 py-2 font-medium text-brand-ink">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            {e.employee_name}
                                                            {hasBossEdit(e.notes) && (
                                                                <span
                                                                    title="老板修改过"
                                                                    className="text-[10px] bg-blueberry/30 text-blue-800 px-1.5 py-0.5 rounded-full"
                                                                >
                                                                    🔔
                                                                </span>
                                                            )}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-2 text-muted">
                                                        {e.position}
                                                    </td>
                                                    <td className="px-4 py-2 text-right font-num">
                                                        {fmtMoney(e.total_payable)}
                                                    </td>
                                                    <td className="px-4 py-2 text-right font-num text-brand-deep font-medium">
                                                        {fmtMoney(e.net_pay)}
                                                    </td>
                                                    <td className="px-4 py-2">
                                                        <EntryStatus status={e.status} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        );
                    })}
                </section>
            </div>
        </main>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <div className="text-xs text-muted mb-1">{label}</div>
            <div className="font-medium text-brand-ink">{value}</div>
        </div>
    );
}

function PeriodBadge({ status }: { status: string }) {
    const map: Record<string, { label: string; cls: string }> = {
        upcoming: { label: '即将开始', cls: 'bg-blueberry/30 text-blue-800' },
        open: { label: '填报中', cls: 'bg-brand-soft text-brand-ink' },
        closed: { label: '已截止', cls: 'bg-line text-muted' },
        archived: { label: '已归档', cls: 'bg-line text-muted' },
    };
    const m = map[status] ?? { label: status, cls: 'bg-line text-muted' };
    return (
        <span
            className={`inline-block text-xs font-medium px-2 py-1 rounded-full ${m.cls}`}
        >
            {m.label}
        </span>
    );
}

function EntryStatus({ status }: { status: string }) {
    const map: Record<string, { label: string; cls: string }> = {
        draft: { label: '草稿', cls: 'bg-sunshine/40 text-yellow-800' },
        submitted: { label: '待审', cls: 'bg-peach/30 text-orange-800' },
        approved: { label: '已通过', cls: 'bg-brand-soft text-brand-ink' },
        rejected: { label: '已驳回', cls: 'bg-strawberry/30 text-red-700' },
    };
    const m = map[status] ?? { label: status, cls: 'bg-line text-muted' };
    return (
        <span
            className={`inline-block text-xs font-medium px-2 py-1 rounded-full ${m.cls}`}
        >
            {m.label}
        </span>
    );
}
