import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { approveGroupAction, rejectGroupAction } from '../../actions';

const fmtMoney = (v: number | string | null) =>
    `¥${Number(v ?? 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const fmtDateTime = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function aggregateStatus(statuses: Set<string>): 'draft' | 'submitted' | 'approved' | 'rejected' | 'mixed' {
    if (statuses.size === 0) return 'draft';
    if (statuses.has('rejected')) return 'rejected';
    if (statuses.has('submitted')) return 'submitted';
    if (statuses.size === 1 && statuses.has('approved')) return 'approved';
    if (statuses.size === 1 && statuses.has('draft')) return 'draft';
    return 'mixed';
}

export default async function GroupDetailPage({
    params,
    searchParams,
}: {
    params: Promise<{ period_id: string; store_id: string }>;
    searchParams: Promise<{ err?: string }>;
}) {
    const { period_id, store_id } = await params;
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
        .select('id, name, full_name, overtime_rate, full_attendance_bonus')
        .eq('id', store_id)
        .single();
    if (!store) notFound();

    const { data: period } = await supabase
        .from('payroll_periods')
        .select('id, year_month, standard_attendance_days, open_date, close_date, status')
        .eq('id', period_id)
        .single();
    if (!period) notFound();

    const { data: entries } = await supabase
        .from('payroll_entries')
        .select(
            'id, employee_name, position, total_payable, net_pay, status, submitted_at, reviewed_at, reject_reason, submitted_by, reviewed_by, base_salary, actual_attendance',
        )
        .eq('period_id', period_id)
        .eq('store_id', store_id)
        .order('created_at');

    const rows = entries ?? [];
    const statuses = new Set(rows.map((r) => r.status));
    const groupStatus = aggregateStatus(statuses);

    const totals = rows.reduce(
        (acc, e) => {
            acc.payable += Number(e.total_payable);
            acc.net += Number(e.net_pay);
            return acc;
        },
        { payable: 0, net: 0 },
    );

    const lastSubmitted = rows
        .map((r) => r.submitted_at)
        .filter(Boolean)
        .sort()
        .pop() as string | null | undefined;
    const lastReviewed = rows
        .map((r) => r.reviewed_at)
        .filter(Boolean)
        .sort()
        .pop() as string | null | undefined;

    const rejectReason = rows.find((r) => r.status === 'rejected')?.reject_reason ?? null;

    // 拉提交人 / 审核人姓名
    const submittedBy = rows.find((r) => r.submitted_by)?.submitted_by;
    const reviewedBy = rows.find((r) => r.reviewed_by)?.reviewed_by;
    const { data: submitter } = submittedBy
        ? await supabase.from('users').select('name').eq('id', submittedBy).single()
        : { data: null };
    const { data: reviewer } = reviewedBy
        ? await supabase.from('users').select('name').eq('id', reviewedBy).single()
        : { data: null };

    return (
        <main className="min-h-screen px-4 py-8 md:px-8">
            <div className="max-w-6xl mx-auto animate-bubble-pop">
                <header className="mb-6">
                    <Link
                        href="/admin/review"
                        className="text-sm text-muted hover:text-brand-deep transition"
                    >
                        ← 返回审核列表
                    </Link>
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                        <h1 className="text-2xl font-bold text-brand-ink">
                            🏪 {store.name} · {period.year_month}
                        </h1>
                        <GroupBadge status={groupStatus} />
                    </div>
                    <p className="text-xs text-muted mt-1">
                        {store.full_name} · 应出勤 {period.standard_attendance_days} 天 · 加班 ¥
                        {store.overtime_rate}/h · 全勤奖 ¥{store.full_attendance_bonus}
                    </p>
                </header>

                {sp.err && (
                    <div className="bg-strawberry/20 text-red-700 rounded-soft p-4 mb-6 animate-wiggle">
                        ❌ {sp.err}
                    </div>
                )}

                {rejectReason && groupStatus === 'rejected' && (
                    <div className="bg-strawberry/15 border border-strawberry/40 rounded-bubble p-5 mb-6">
                        <div className="text-sm font-semibold text-red-700 mb-1">
                            上次驳回原因
                        </div>
                        <div className="text-sm text-ink whitespace-pre-wrap">{rejectReason}</div>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
                    {/* 左:员工列表 */}
                    <div className="bg-white rounded-bubble shadow-leaf-sm overflow-hidden">
                        <div className="bg-brand-mist px-4 py-3 flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-brand-ink">
                                员工明细({rows.length} 人)
                            </h3>
                            <div className="text-xs text-muted">
                                点员工行右侧"编辑"可改任意字段
                            </div>
                        </div>
                        {rows.length === 0 ? (
                            <div className="p-10 text-center text-muted text-sm">
                                本店本期没有员工
                            </div>
                        ) : (
                            <>
                                <div className="hidden md:grid grid-cols-[1fr_80px_100px_120px_120px_100px_60px] gap-3 px-4 py-2 text-xs text-muted border-b border-line">
                                    <div>员工</div>
                                    <div>岗位</div>
                                    <div className="text-right">基础工资</div>
                                    <div className="text-right">应付</div>
                                    <div className="text-right">实发</div>
                                    <div>状态</div>
                                    <div></div>
                                </div>
                                {rows.map((e) => (
                                    <div
                                        key={e.id}
                                        className="grid grid-cols-2 md:grid-cols-[1fr_80px_100px_120px_120px_100px_60px] gap-3 px-4 py-3 border-t border-line items-center hover:bg-brand-mist/40 transition"
                                    >
                                        <div className="font-medium text-brand-ink">
                                            {e.employee_name}
                                        </div>
                                        <div className="text-xs text-muted">{e.position}</div>
                                        <div className="text-right font-num text-sm hidden md:block">
                                            {fmtMoney(e.base_salary)}
                                        </div>
                                        <div className="text-right font-num text-sm">
                                            {fmtMoney(e.total_payable)}
                                        </div>
                                        <div className="text-right font-num text-sm font-medium text-brand-deep">
                                            {fmtMoney(e.net_pay)}
                                        </div>
                                        <div>
                                            <EntryStatus status={e.status} />
                                        </div>
                                        <div className="text-right">
                                            <Link
                                                href={`/admin/entries/${e.id}/edit`}
                                                className="text-xs text-brand-deep hover:underline"
                                            >
                                                编辑
                                            </Link>
                                        </div>
                                    </div>
                                ))}
                            </>
                        )}
                    </div>

                    {/* 右:操作区 */}
                    <div className="space-y-4">
                        <div className="bg-white rounded-bubble shadow-leaf p-6 sticky top-4">
                            <h3 className="text-sm font-semibold text-brand-ink mb-4">
                                💰 整店合计
                            </h3>
                            <div className="space-y-2 mb-4">
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted">员工数</span>
                                    <span className="font-num font-medium text-brand-ink">
                                        {rows.length} 人
                                    </span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted">应发总额</span>
                                    <span className="font-num font-bold text-xl text-brand-ink">
                                        {fmtMoney(totals.payable)}
                                    </span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted">实发总额</span>
                                    <span className="font-num font-bold text-xl text-brand-deep">
                                        {fmtMoney(totals.net)}
                                    </span>
                                </div>
                            </div>

                            <div className="text-xs text-muted space-y-1 pt-3 border-t border-line">
                                <Meta label="提交人" value={submitter?.name ?? '—'} />
                                <Meta label="提交时间" value={fmtDateTime(lastSubmitted ?? null)} />
                                <Meta label="审核人" value={reviewer?.name ?? '—'} />
                                <Meta label="审核时间" value={fmtDateTime(lastReviewed ?? null)} />
                            </div>

                            {/* 操作 */}
                            <div className="mt-5 space-y-2 pt-4 border-t border-line">
                                {groupStatus === 'submitted' && (
                                    <>
                                        <form action={approveGroupAction}>
                                            <input type="hidden" name="period_id" value={period_id} />
                                            <input type="hidden" name="store_id" value={store_id} />
                                            <button
                                                type="submit"
                                                className="w-full bg-brand hover:bg-brand-deep text-white font-medium py-3 rounded-soft shadow-leaf transition"
                                            >
                                                ✓ 整店通过审核
                                            </button>
                                        </form>
                                        <details>
                                            <summary className="cursor-pointer text-sm text-strawberry hover:text-red-700 text-center py-2 list-none">
                                                ✗ 整店驳回(展开填原因)
                                            </summary>
                                            <form action={rejectGroupAction} className="mt-2 space-y-2">
                                                <input type="hidden" name="period_id" value={period_id} />
                                                <input type="hidden" name="store_id" value={store_id} />
                                                <textarea
                                                    name="reject_reason"
                                                    rows={3}
                                                    required
                                                    placeholder="比如:基础工资填错了,张三应该是 6500"
                                                    className="w-full px-3 py-2 rounded-soft border border-line focus:border-strawberry outline-none text-sm"
                                                />
                                                <button
                                                    type="submit"
                                                    className="w-full bg-strawberry hover:bg-red-400 text-white font-medium py-2.5 rounded-soft transition text-sm"
                                                >
                                                    确认驳回(店长会看到原因)
                                                </button>
                                            </form>
                                        </details>
                                    </>
                                )}

                                {groupStatus === 'approved' && (
                                    <>
                                        <a
                                            href={`/api/export/${period_id}/${store_id}`}
                                            className="block text-center w-full bg-brand hover:bg-brand-deep text-white font-medium py-3 rounded-soft shadow-leaf transition"
                                        >
                                            📥 导出本店工资单 (Excel)
                                        </a>
                                        <p className="text-xs text-muted text-center pt-1">
                                            文件名:{period.year_month.replace('-', '年')}月 {store.name} 工资单.xlsx
                                        </p>
                                        <details className="pt-2">
                                            <summary className="cursor-pointer text-xs text-muted hover:text-strawberry text-center py-2 list-none">
                                                改主意?展开驳回回去
                                            </summary>
                                            <form action={rejectGroupAction} className="mt-2 space-y-2">
                                                <input type="hidden" name="period_id" value={period_id} />
                                                <input type="hidden" name="store_id" value={store_id} />
                                                <textarea
                                                    name="reject_reason"
                                                    rows={3}
                                                    required
                                                    className="w-full px-3 py-2 rounded-soft border border-line text-sm"
                                                    placeholder="原因..."
                                                />
                                                <button
                                                    type="submit"
                                                    className="w-full bg-strawberry hover:bg-red-400 text-white font-medium py-2 rounded-soft transition text-sm"
                                                >
                                                    驳回回去
                                                </button>
                                            </form>
                                        </details>
                                    </>
                                )}

                                {groupStatus === 'rejected' && (
                                    <form action={approveGroupAction}>
                                        <input type="hidden" name="period_id" value={period_id} />
                                        <input type="hidden" name="store_id" value={store_id} />
                                        <button
                                            type="submit"
                                            className="w-full bg-brand hover:bg-brand-deep text-white font-medium py-2.5 rounded-soft transition text-sm"
                                        >
                                            ✓ 改主意 · 整店通过
                                        </button>
                                        <p className="text-xs text-muted text-center mt-2">
                                            等店长改完重新提交也行
                                        </p>
                                    </form>
                                )}

                                {(groupStatus === 'draft' || groupStatus === 'mixed') && (
                                    <p className="text-xs text-muted text-center py-2">
                                        {groupStatus === 'draft' ? '店长还在填写,暂时没法审' : '混合状态,等店长重新提交'}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}

function Meta({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex justify-between">
            <span>{label}</span>
            <span className="text-brand-ink">{value}</span>
        </div>
    );
}

function GroupBadge({ status }: { status: string }) {
    const map: Record<string, { label: string; cls: string }> = {
        draft: { label: '草稿', cls: 'bg-sunshine/40 text-yellow-800' },
        submitted: { label: '待审', cls: 'bg-peach/30 text-orange-800' },
        approved: { label: '已通过 ✓', cls: 'bg-brand-soft text-brand-ink' },
        rejected: { label: '已驳回', cls: 'bg-strawberry/30 text-red-700' },
        mixed: { label: '混合状态', cls: 'bg-blueberry/30 text-blue-800' },
    };
    const m = map[status] ?? { label: status, cls: 'bg-line text-muted' };
    return (
        <span className={`inline-block text-xs font-medium px-3 py-1 rounded-full ${m.cls}`}>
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
        <span className={`inline-block text-[10px] font-medium px-2 py-0.5 rounded-full ${m.cls}`}>
            {m.label}
        </span>
    );
}
