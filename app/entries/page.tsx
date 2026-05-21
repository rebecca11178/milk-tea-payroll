import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { submitAllAction } from './actions';
import { extractBossEdits } from '@/lib/notes';
import { getOrCreatePeriod, currentYearMonth } from '@/lib/period';
import { ManagerPeriodPicker } from './_components/ManagerPeriodPicker';
import { EmployeeTable } from './_components/EmployeeTable';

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
            ? '本月已审核通过,封闭'
            : null;

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-5xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                {/* 头部 — 杂志感 */}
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
                        / Payroll Form · {period.year_month}
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            工资填报
                        </h1>
                        <div
                            className="h-px flex-1 mb-2"
                            style={{ background: 'var(--color-border-strong)' }}
                        />
                        <span
                            className="text-xs font-mono uppercase tracking-widest"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            {store?.name}
                        </span>
                    </div>
                    <p
                        className="text-xs mt-2 font-mono"
                        style={{ color: 'var(--color-text-dim)' }}
                    >
                        截止 {period.close_date}
                    </p>
                </header>

                {/* 月份选择 */}
                <section
                    className="rounded-[16px] p-4 mb-6 flex items-center gap-4 flex-wrap"
                    style={{
                        backgroundColor: 'var(--color-bg-surface)',
                        border: '1px solid var(--color-border-soft)',
                    }}
                >
                    <div
                        className="text-[10px] uppercase tracking-[0.3em] font-mono"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        Month
                    </div>
                    <ManagerPeriodPicker current={period.year_month} />
                </section>

                {sp.saved && <SuccessBanner saved={sp.saved} />}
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

                {/* 老板修改记录 banner */}
                {totalBossEdits > 0 && (
                    <div
                        className="rounded-[16px] p-5 mb-6"
                        style={{
                            backgroundColor: 'rgba(185, 141, 159, 0.1)',
                            border: '1px solid var(--color-vintage-rose)',
                        }}
                    >
                        <div className="flex items-center gap-2 mb-3">
                            <span
                                className="text-[10px] font-mono uppercase tracking-[0.2em] px-2 py-0.5"
                                style={{
                                    backgroundColor: 'var(--color-vintage-rose)',
                                    color: '#FAFAF7',
                                }}
                            >
                                Boss Edit
                            </span>
                            <span
                                className="font-semibold text-sm"
                                style={{ color: 'var(--color-vintage-rose-ink)' }}
                            >
                                老板对本月做了 {totalBossEdits} 处调整
                            </span>
                        </div>
                        <div className="space-y-2">
                            {rows
                                .filter((r) => bossEditsByEntry.has(r.id))
                                .map((r) => {
                                    const edits = bossEditsByEntry.get(r.id) ?? [];
                                    return (
                                        <div
                                            key={r.id}
                                            className="text-sm rounded-[8px] p-2.5"
                                            style={{
                                                backgroundColor: 'var(--color-bg-surface)',
                                            }}
                                        >
                                            <span
                                                className="font-medium"
                                                style={{ color: 'var(--color-text-strong)' }}
                                            >
                                                {r.employee_name}
                                            </span>
                                            <span
                                                className="text-xs ml-2 font-mono"
                                                style={{ color: 'var(--color-text-dim)' }}
                                            >
                                                ({edits.length} 次)
                                            </span>
                                            <ul className="mt-1 space-y-0.5">
                                                {edits.map((ed, i) => (
                                                    <li
                                                        key={i}
                                                        className="text-xs"
                                                        style={{ color: 'var(--color-text-mid)' }}
                                                    >
                                                        <span
                                                            className="font-mono"
                                                            style={{
                                                                color: 'var(--color-text-faint)',
                                                            }}
                                                        >
                                                            {ed.ts}
                                                        </span>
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

                {/* 提交状态 + stat + 操作 */}
                <section
                    className="rounded-[16px] p-6 mb-6"
                    style={{
                        backgroundColor: 'var(--color-bg-surface)',
                        border: '1px solid var(--color-border-soft)',
                        boxShadow: 'var(--shadow-soft)',
                    }}
                >
                    <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                        <div
                            className="text-[10px] uppercase tracking-[0.3em] font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / Status
                        </div>
                        <GroupBadge status={groupStatus} />
                    </div>

                    {groupStatus === 'rejected' && rejectReason && (
                        <div
                            className="rounded-[12px] p-4 mb-4"
                            style={{
                                backgroundColor: 'rgba(252, 165, 165, 0.1)',
                                border: '1px solid rgba(252, 165, 165, 0.35)',
                            }}
                        >
                            <div
                                className="text-[10px] font-mono uppercase tracking-[0.2em] font-semibold mb-2"
                                style={{ color: '#B91C1C' }}
                            >
                                / Rejected · 驳回原因
                            </div>
                            <div
                                className="text-sm whitespace-pre-wrap"
                                style={{ color: 'var(--color-text-strong)' }}
                            >
                                {rejectReason}
                            </div>
                            <div
                                className="text-xs mt-2"
                                style={{ color: 'var(--color-text-dim)' }}
                            >
                                改完之后,再点下面「重新提交」
                            </div>
                        </div>
                    )}

                    <div
                        className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-5 pt-4 border-t"
                        style={{ borderColor: 'var(--color-border-soft)' }}
                    >
                        <Stat label="EMPLOYEES" value={`${rows.length}`} unit="人" />
                        <Stat label="PAYABLE" value={fmtMoney(totals.payable)} />
                        <Stat label="NET PAY" value={fmtMoney(totals.net)} accent />
                    </div>

                    {/* 主操作 */}
                    <div
                        className="flex gap-2 flex-wrap pt-4 border-t"
                        style={{ borderColor: 'var(--color-border-soft)' }}
                    >
                        {canAdd && (
                            <>
                                <Link
                                    href={`/entries/new?month=${period.year_month}`}
                                    className="font-medium px-4 py-2.5 rounded-[8px] text-sm transition hover:opacity-90"
                                    style={{
                                        backgroundColor: 'var(--color-bg-page)',
                                        border: '1px solid var(--color-border-strong)',
                                        color: 'var(--color-text-strong)',
                                    }}
                                >
                                    + 添加员工
                                </Link>
                                <Link
                                    href={`/entries/upload?month=${period.year_month}`}
                                    className="font-medium px-4 py-2.5 rounded-[8px] text-sm transition hover:opacity-90"
                                    style={{
                                        backgroundColor: 'var(--color-bg-page)',
                                        border: '1px solid var(--color-border-strong)',
                                        color: 'var(--color-text-strong)',
                                    }}
                                >
                                    📂 上传 Excel
                                </Link>
                            </>
                        )}
                        {canSubmit && (
                            <form action={submitAllAction}>
                                <input type="hidden" name="period_id" value={period.id} />
                                <button
                                    type="submit"
                                    className="font-medium px-5 py-2.5 rounded-[8px] text-sm transition hover:opacity-90"
                                    style={{
                                        backgroundColor: 'var(--color-forest)',
                                        color: '#FAFAF7',
                                    }}
                                >
                                    {groupStatus === 'rejected'
                                        ? '重新提交 →'
                                        : `提交全部 ${rows.length} 人 →`}
                                </button>
                            </form>
                        )}
                        {lockedMsg && (
                            <p
                                className="text-sm py-2 font-mono"
                                style={{ color: 'var(--color-text-dim)' }}
                            >
                                · {lockedMsg}
                            </p>
                        )}
                    </div>
                </section>

                {/* 员工列表 */}
                <section>
                    <div className="flex items-baseline justify-between mb-4">
                        <h3
                            className="text-sm font-semibold"
                            style={{ color: 'var(--color-text-strong)' }}
                        >
                            员工明细
                        </h3>
                        <span
                            className="text-[10px] uppercase tracking-[0.3em] font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / {rows.length} Records
                        </span>
                    </div>
                    {rows.length === 0 ? (
                        <div
                            className="rounded-[16px] p-10 text-center"
                            style={{
                                backgroundColor: 'var(--color-bg-surface)',
                                border: '1px solid var(--color-border-soft)',
                            }}
                        >
                            <p
                                className="text-sm"
                                style={{ color: 'var(--color-text-dim)' }}
                            >
                                还没有员工,点上面「+ 添加员工」开始
                            </p>
                        </div>
                    ) : (
                        <EmployeeTable rows={rows} canEdit={canAdd} />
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
            <div
                className="text-[10px] uppercase tracking-[0.3em] mb-1.5 font-mono"
                style={{ color: 'var(--color-text-faint)' }}
            >
                {label}
            </div>
            <div
                className="font-bold text-xl font-mono"
                style={{
                    color: accent
                        ? 'var(--color-forest-mid)'
                        : 'var(--color-text-strong)',
                }}
            >
                {value}
                {unit && (
                    <span
                        className="text-sm ml-1 font-normal"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        {unit}
                    </span>
                )}
            </div>
        </div>
    );
}

function GroupBadge({ status }: { status: string }) {
    // V3: 极简 status pill,中英对照
    const map: Record<string, { label: string; bg: string; fg: string }> = {
        empty: {
            label: '— EMPTY ·  空',
            bg: 'var(--color-bg-subtle)',
            fg: 'var(--color-text-dim)',
        },
        draft: {
            label: 'DRAFT · 草稿',
            bg: 'rgba(218, 168, 85, 0.15)',
            fg: 'var(--color-champagne-deep)',
        },
        submitted: {
            label: 'PENDING · 待审',
            bg: 'rgba(218, 168, 85, 0.2)',
            fg: 'var(--color-champagne-deep)',
        },
        approved: {
            label: 'APPROVED · 已通过',
            bg: 'rgba(4, 120, 87, 0.12)',
            fg: 'var(--color-forest)',
        },
        rejected: {
            label: 'REJECTED · 已驳回',
            bg: 'rgba(252, 165, 165, 0.18)',
            fg: '#B91C1C',
        },
    };
    const m = map[status] ?? {
        label: status,
        bg: 'var(--color-bg-subtle)',
        fg: 'var(--color-text-dim)',
    };
    return (
        <span
            className="inline-block text-[10px] font-semibold font-mono px-3 py-1 rounded-[6px] uppercase tracking-[0.15em]"
            style={{ backgroundColor: m.bg, color: m.fg }}
        >
            {m.label}
        </span>
    );
}

function SuccessBanner({ saved }: { saved: string }) {
    const known: Record<string, string> = {
        add: '已添加员工',
        submit: '已提交,等待老板审核',
        delete: '已删除一名员工',
        edit: '已保存修改',
    };
    const msg = known[saved] ?? saved;
    return (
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
            {msg}
        </div>
    );
}
