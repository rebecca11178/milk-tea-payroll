import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { submitAllAction, deleteEntryAction } from './actions';
import { hasBossEdit, extractBossEdits } from '@/lib/notes';
import { getOrCreatePeriod, currentYearMonth } from '@/lib/period';
import { ManagerPeriodPicker } from './_components/ManagerPeriodPicker';

const fmtMoney = (v: number | string | null) =>
    `¥${Number(v ?? 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

type EntryRow = {
    id: string;
    employee_name: string;
    position: string;
    total_payable: number;
    net_pay: number;
    status: string;
    reject_reason: string | null;
    notes: string | null;
};

function computeGroupStatus(rows: EntryRow[]): 'empty' | 'draft' | 'submitted' | 'approved' | 'rejected' {
    if (rows.length === 0) return 'empty';
    const statuses = new Set(rows.map((r) => r.status));
    if (statuses.has('rejected')) return 'rejected';
    if (statuses.has('submitted')) return 'submitted';
    if (statuses.size === 1 && statuses.has('approved')) return 'approved';
    return 'draft';
}

export default async function EntriesPage({
    searchParams,
}: {
    searchParams: Promise<{ saved?: string; err?: string; month?: string }>;
}) {
    const sp = await searchParams;
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const { data: profile } = await supabase
        .from('users')
        .select('id, name, role, store_id')
        .eq('id', user.id)
        .single();
    if (profile?.role !== 'manager' || !profile.store_id) redirect('/');

    const { data: store } = await supabase
        .from('stores')
        .select('name, full_name')
        .eq('id', profile.store_id)
        .single();

    // 选定月份(默认当前日历月)
    const requestedYM = sp.month ?? currentYearMonth();
    const period = await getOrCreatePeriod(supabase, requestedYM);

    if (!period) {
        return (
            <main className="min-h-screen flex items-center justify-center px-4">
                <div className="text-center bg-white rounded-bubble shadow-leaf p-10 max-w-md">
                    <div className="text-5xl mb-4">⏸</div>
                    <h2 className="text-xl font-bold text-brand-ink mb-2">
                        月份格式不对
                    </h2>
                    <p className="text-muted text-sm mb-4">
                        ?month 必须是 YYYY-MM 格式
                    </p>
                    <Link href="/entries" className="text-brand-deep text-sm">
                        ← 回到本月
                    </Link>
                </div>
            </main>
        );
    }

    const { data: entries } = await supabase
        .from('payroll_entries')
        .select('id, employee_name, position, total_payable, net_pay, status, reject_reason, notes')
        .eq('period_id', period.id)
        .eq('store_id', profile.store_id)
        .order('created_at');

    const rows = (entries ?? []) as EntryRow[];
    const groupStatus = computeGroupStatus(rows);
    const rejectReason = rows.find((r) => r.status === 'rejected')?.reject_reason ?? null;

    // 老板修改汇总
    const bossEditsByEntry = new Map<string, ReturnType<typeof extractBossEdits>>();
    for (const r of rows) {
        const edits = extractBossEdits(r.notes);
        if (edits.length > 0) bossEditsByEntry.set(r.id, edits);
    }
    const totalBossEdits = Array.from(bossEditsByEntry.values()).reduce(
        (s, arr) => s + arr.length,
        0,
    );

    const totals = rows.reduce(
        (acc, e) => {
            acc.payable += Number(e.total_payable);
            acc.net += Number(e.net_pay);
            return acc;
        },
        { payable: 0, net: 0 },
    );

    const canAdd = groupStatus === 'empty' || groupStatus === 'draft' || groupStatus === 'rejected';
    const canSubmit = (groupStatus === 'draft' || groupStatus === 'rejected') && rows.length > 0;
    const lockedMsg =
        groupStatus === 'submitted'
            ? '已提交,等老板审核中'
            : groupStatus === 'approved'
            ? '老板已审核通过,本月封闭 🎉'
            : null;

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
                        📝 {period.year_month} 工资填报
                    </h1>
                    <p className="text-xs text-muted mt-1">
                        {store?.name} · 应出勤 {period.standard_attendance_days} 天 · 截止 {period.close_date}
                    </p>
                </div>

                {/* 月份选择 */}
                <section className="bg-white rounded-bubble shadow-leaf-sm p-4 mb-6 flex items-center gap-4 flex-wrap">
                    <div className="text-xs text-muted">填报月份</div>
                    <ManagerPeriodPicker current={period.year_month} />
                    <span className="text-xs text-muted">
                        2026 ~ 2075,选哪月就填哪月
                    </span>
                </section>

                {sp.saved && <SuccessBanner saved={sp.saved} />}
                {sp.err && (
                    <div className="bg-strawberry/20 text-red-700 rounded-soft p-4 mb-6 animate-wiggle">
                        ❌ {sp.err}
                    </div>
                )}

                {/* 老板修改记录 banner */}
                {totalBossEdits > 0 && (
                    <div className="bg-blueberry/15 border border-blueberry/50 rounded-bubble p-5 mb-6 animate-bubble-pop">
                        <div className="flex items-center gap-2 mb-3">
                            <span className="text-xl">🔔</span>
                            <span className="font-semibold text-blue-900">
                                老板对本月做了 {totalBossEdits} 处调整
                            </span>
                        </div>
                        <div className="space-y-2">
                            {rows
                                .filter((r) => bossEditsByEntry.has(r.id))
                                .map((r) => {
                                    const edits = bossEditsByEntry.get(r.id) ?? [];
                                    return (
                                        <div key={r.id} className="text-sm bg-white/50 rounded-soft p-2.5">
                                            <span className="font-medium text-brand-ink">
                                                {r.employee_name}
                                            </span>
                                            <span className="text-xs text-muted ml-2">
                                                ({edits.length} 次)
                                            </span>
                                            <ul className="mt-1 space-y-0.5">
                                                {edits.map((ed, i) => (
                                                    <li key={i} className="text-xs text-ink">
                                                        <span className="text-muted">{ed.ts}</span>
                                                        {' · '}
                                                        {ed.changes}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    );
                                })}
                        </div>
                    </div>
                )}

                {/* 提交状态 + 操作 */}
                <section className="bg-white rounded-bubble shadow-leaf p-6 mb-6">
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-3">
                        <h2 className="text-lg font-semibold text-brand-ink">本月名册</h2>
                        <GroupBadge status={groupStatus} />
                    </div>

                    {groupStatus === 'rejected' && rejectReason && (
                        <div className="bg-strawberry/15 border border-strawberry/40 rounded-soft p-4 mb-4">
                            <div className="text-xs font-semibold text-red-700 mb-1">
                                老板驳回了 — 原因
                            </div>
                            <div className="text-sm text-ink whitespace-pre-wrap">
                                {rejectReason}
                            </div>
                            <div className="text-xs text-muted mt-2">
                                改完之后,再点下面"重新提交"
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-5">
                        <Stat label="员工数" value={`${rows.length}`} unit="人" />
                        <Stat label="应发总额" value={fmtMoney(totals.payable)} />
                        <Stat label="实发总额" value={fmtMoney(totals.net)} accent />
                    </div>

                    {/* 主操作 */}
                    <div className="flex gap-3 flex-wrap pt-4 border-t border-line">
                        {canAdd && (
                            <Link
                                href={`/entries/new?month=${period.year_month}`}
                                className="bg-brand-soft hover:bg-brand-bud text-brand-ink font-medium px-4 py-2.5 rounded-soft text-sm transition"
                            >
                                + 添加员工
                            </Link>
                        )}
                        {canSubmit && (
                            <form action={submitAllAction}>
                                <input type="hidden" name="period_id" value={period.id} />
                                <button
                                    type="submit"
                                    className="bg-brand hover:bg-brand-deep text-white font-medium px-5 py-2.5 rounded-soft shadow-leaf text-sm transition"
                                >
                                    {groupStatus === 'rejected'
                                        ? '改完了 · 重新提交 ✨'
                                        : `提交全部 ${rows.length} 人给老板审核 ✨`}
                                </button>
                            </form>
                        )}
                        {lockedMsg && (
                            <p className="text-sm text-muted py-2">🔒 {lockedMsg}</p>
                        )}
                    </div>
                </section>

                {/* 员工列表 */}
                <section>
                    <h3 className="text-lg font-semibold text-brand-ink mb-3">
                        员工 ({rows.length})
                    </h3>
                    {rows.length === 0 ? (
                        <div className="bg-white rounded-bubble shadow-leaf-sm p-10 text-center">
                            <div className="text-5xl mb-3">🌱</div>
                            <p className="text-muted text-sm">
                                还没有员工 · 点上面"+ 添加员工"开始
                            </p>
                        </div>
                    ) : (
                        <div className="bg-white rounded-bubble shadow-leaf-sm overflow-hidden">
                            <div className="hidden md:grid grid-cols-[1fr_80px_120px_120px_160px] gap-3 px-4 py-3 bg-brand-mist text-xs font-medium text-brand-ink">
                                <div>员工</div>
                                <div>岗位</div>
                                <div className="text-right">应付</div>
                                <div className="text-right">实发</div>
                                <div className="text-right">操作</div>
                            </div>
                            {rows.map((e) => (
                                <div
                                    key={e.id}
                                    className="grid grid-cols-2 md:grid-cols-[1fr_80px_120px_120px_160px] gap-3 px-4 py-3 border-t border-line items-center hover:bg-brand-mist/40 transition"
                                >
                                    <div className="font-medium text-brand-ink flex items-center gap-1.5">
                                        {e.employee_name}
                                        {hasBossEdit(e.notes) && (
                                            <span
                                                title="老板修改过"
                                                className="text-xs bg-blueberry/30 text-blue-800 px-1.5 py-0.5 rounded-full"
                                            >
                                                🔔 已调整
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-sm text-muted">{e.position}</div>
                                    <div className="text-right font-num text-sm">
                                        {fmtMoney(e.total_payable)}
                                    </div>
                                    <div className="text-right font-num text-sm font-medium text-brand-deep">
                                        {fmtMoney(e.net_pay)}
                                    </div>
                                    <div className="flex gap-3 justify-end items-center text-xs">
                                        {canAdd ? (
                                            <>
                                                <Link
                                                    href={`/entries/${e.id}/edit`}
                                                    className="text-brand-deep hover:underline"
                                                >
                                                    编辑
                                                </Link>
                                                <form action={deleteEntryAction}>
                                                    <input
                                                        type="hidden"
                                                        name="entry_id"
                                                        value={e.id}
                                                    />
                                                    <button
                                                        type="submit"
                                                        className="text-strawberry hover:underline"
                                                    >
                                                        删除
                                                    </button>
                                                </form>
                                            </>
                                        ) : (
                                            <span className="text-muted">—</span>
                                        )}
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

function Stat({
    label,
    value,
    unit,
    accent,
}: {
    label: string;
    value: string;
    unit?: string;
    accent?: boolean;
}) {
    return (
        <div>
            <div className="text-xs text-muted mb-1">{label}</div>
            <div
                className={`font-num font-bold text-xl ${
                    accent ? 'text-brand-deep' : 'text-brand-ink'
                }`}
            >
                {value}
                {unit && (
                    <span className="text-sm text-muted ml-1 font-normal">{unit}</span>
                )}
            </div>
        </div>
    );
}

function GroupBadge({ status }: { status: string }) {
    const map: Record<string, { label: string; cls: string }> = {
        empty: { label: '空名册', cls: 'bg-line text-muted' },
        draft: { label: '草稿 · 编辑中', cls: 'bg-sunshine/40 text-yellow-800' },
        submitted: { label: '待老板审核', cls: 'bg-peach/30 text-orange-800' },
        approved: { label: '已通过 🎉', cls: 'bg-brand-soft text-brand-ink' },
        rejected: { label: '已驳回 · 待修改', cls: 'bg-strawberry/30 text-red-700' },
    };
    const m = map[status] ?? { label: status, cls: 'bg-line text-muted' };
    return (
        <span
            className={`inline-block text-xs font-medium px-3 py-1 rounded-full ${m.cls}`}
        >
            {m.label}
        </span>
    );
}

function SuccessBanner({ saved }: { saved: string }) {
    const msg =
        saved === 'add'
            ? '已添加员工 🌱'
            : saved === 'submit'
            ? '已整店提交给老板审核 ✨ 等老板审完会通知你'
            : saved === 'delete'
            ? '已删除一名员工'
            : saved === 'edit'
            ? '已保存修改'
            : '操作成功';
    return (
        <div className="bg-brand-soft text-brand-ink rounded-soft p-4 mb-6 animate-bubble-pop">
            ✅ {msg}
        </div>
    );
}
