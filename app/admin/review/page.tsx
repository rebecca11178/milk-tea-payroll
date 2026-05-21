import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ReviewFilters } from './_components/ReviewFilters';
import { ReviewGroupList } from './_components/ReviewGroupList';
import { currentYearMonth } from '@/lib/period';

type EntryRow = {
    id: string;
    store_id: string;
    status: string;
    total_payable: number;
    net_pay: number;
    submitted_at: string | null;
    stores: { name: string; full_name: string | null } | null;
};

type Group = {
    storeId: string;
    storeName: string;
    storeFullName: string | null;
    entryCount: number;
    totalPayable: number;
    totalNet: number;
    status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'mixed';
    earliestSubmittedAt: string | null;
};

function aggregateStatus(statuses: Set<string>): Group['status'] {
    if (statuses.size === 0) return 'draft';
    if (statuses.has('rejected')) return 'rejected';
    if (statuses.has('submitted')) return 'submitted';
    if (statuses.size === 1 && statuses.has('approved')) return 'approved';
    if (statuses.size === 1 && statuses.has('draft')) return 'draft';
    return 'mixed';
}

export default async function ReviewListPage({
    searchParams,
}: {
    searchParams: Promise<{
        period?: string;
        status?: string;
        store?: string;
        reviewed?: string;
        err?: string;
    }>;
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

    const { data: periods } = await supabase
        .from('payroll_periods')
        .select('id, year_month, status')
        .order('year_month', { ascending: false });

    const { data: stores } = await supabase
        .from('stores')
        .select('id, name, sort_order')
        .order('sort_order');

    if (!periods || periods.length === 0) {
        return (
            <main className="min-h-screen flex items-center justify-center px-4">
                <p className="text-muted">还没有工资期</p>
            </main>
        );
    }

    // 默认 = 当前真实日历月(优先 open);没有再回退到任意 open;再回退到最新
    const currentYM = currentYearMonth();
    const defaultPeriod =
        periods.find((p) => p.year_month === currentYM && p.status === 'open') ??
        periods.find((p) => p.year_month === currentYM) ??
        periods.find((p) => p.status === 'open') ??
        periods[0];
    const periodId = sp.period ?? defaultPeriod.id;
    const status = sp.status ?? 'submitted';
    const storeIdFilter = sp.store ?? '';

    // 拉本期所有条目,在内存里聚合成 group
    const { data: entries } = await supabase
        .from('payroll_entries')
        .select(
            'id, store_id, status, total_payable, net_pay, submitted_at, stores(name, full_name)',
        )
        .eq('period_id', periodId);

    const groupMap = new Map<string, {
        storeId: string;
        storeName: string;
        storeFullName: string | null;
        entryCount: number;
        totalPayable: number;
        totalNet: number;
        statuses: Set<string>;
        earliestSubmittedAt: string | null;
    }>();

    for (const e of (entries ?? []) as unknown as EntryRow[]) {
        if (!groupMap.has(e.store_id)) {
            groupMap.set(e.store_id, {
                storeId: e.store_id,
                storeName: e.stores?.name ?? '—',
                storeFullName: e.stores?.full_name ?? null,
                entryCount: 0,
                totalPayable: 0,
                totalNet: 0,
                statuses: new Set(),
                earliestSubmittedAt: null,
            });
        }
        const g = groupMap.get(e.store_id)!;
        g.entryCount += 1;
        g.totalPayable += Number(e.total_payable);
        g.totalNet += Number(e.net_pay);
        g.statuses.add(e.status);
        if (
            e.submitted_at &&
            (!g.earliestSubmittedAt || e.submitted_at < g.earliestSubmittedAt)
        ) {
            g.earliestSubmittedAt = e.submitted_at;
        }
    }

    let groups: Group[] = Array.from(groupMap.values()).map((g) => ({
        storeId: g.storeId,
        storeName: g.storeName,
        storeFullName: g.storeFullName,
        entryCount: g.entryCount,
        totalPayable: g.totalPayable,
        totalNet: g.totalNet,
        status: aggregateStatus(g.statuses),
        earliestSubmittedAt: g.earliestSubmittedAt,
    }));

    // 统计 tabs 计数(在筛选状态前统计)
    const countByStatus: Record<string, number> = {};
    for (const g of groups) {
        countByStatus[g.status] = (countByStatus[g.status] ?? 0) + 1;
    }

    // 整月进度:凡是"提交了"(submitted/rejected/approved)的店都通过 = 合格
    // draft 不算(店长还没提交,跟批量导出无关)
    const approvedStoreCount = countByStatus['approved'] ?? 0;
    const submittedStoreCount = countByStatus['submitted'] ?? 0;
    const rejectedStoreCount = countByStatus['rejected'] ?? 0;
    const mixedStoreCount = countByStatus['mixed'] ?? 0;
    const pendingStores = submittedStoreCount + rejectedStoreCount + mixedStoreCount;
    const submittedStores = approvedStoreCount + pendingStores; // 提交了的店总数
    const allApproved = pendingStores === 0 && approvedStoreCount > 0;

    if (status !== 'all') {
        groups = groups.filter((g) => g.status === status);
    }
    if (storeIdFilter) {
        groups = groups.filter((g) => g.storeId === storeIdFilter);
    }

    // 排序:rejected > submitted > draft > approved
    const priority: Record<string, number> = {
        rejected: 0,
        submitted: 1,
        mixed: 2,
        draft: 3,
        approved: 4,
    };
    groups.sort((a, b) => (priority[a.status] ?? 99) - (priority[b.status] ?? 99));

    const periodLabel = periods.find((p) => p.id === periodId)?.year_month ?? '';

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-6xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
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
                        / Review Workbench · {periodLabel}
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            审核工作台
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
                        以「店铺」为单位审核 · 整店通过 / 驳回 / 改字段 · 勾选多家可批量驳回
                    </p>
                </header>

                {sp.reviewed && (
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
                        {sp.reviewed}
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

                {/* 整月进度卡 */}
                <section
                    className="rounded-[16px] p-6 mb-6"
                    style={{
                        backgroundColor: allApproved
                            ? 'var(--color-forest-mist)'
                            : 'var(--color-bg-surface)',
                        border: '1px solid var(--color-border-soft)',
                        boxShadow: 'var(--shadow-soft)',
                    }}
                >
                    <div
                        className="text-[10px] uppercase tracking-[0.3em] font-mono mb-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Progress · {periodLabel}
                    </div>
                    <div className="flex items-center justify-between flex-wrap gap-4">
                        <div>
                            {submittedStores === 0 ? (
                                <div
                                    className="text-base"
                                    style={{ color: 'var(--color-text-dim)' }}
                                >
                                    本月还没有店提交工资
                                </div>
                            ) : (
                                <div
                                    className="text-3xl font-bold font-mono"
                                    style={{ color: 'var(--color-text-strong)' }}
                                >
                                    {approvedStoreCount}
                                    <span style={{ color: 'var(--color-text-faint)' }}>
                                        {' / '}
                                        {submittedStores}
                                    </span>{' '}
                                    <span
                                        className="text-sm font-normal"
                                        style={{ color: 'var(--color-text-dim)' }}
                                    >
                                        家已通过
                                    </span>
                                </div>
                            )}
                        </div>
                        {allApproved ? (
                            <a
                                href={`/api/export/${periodId}`}
                                className="font-medium px-5 py-2.5 rounded-[8px] transition text-sm hover:opacity-90 flex items-center gap-2"
                                style={{
                                    backgroundColor: 'var(--color-forest)',
                                    color: '#FAFAF7',
                                }}
                                title={`下载本月 ${approvedStoreCount} 家店的工资单压缩包`}
                            >
                                📦 一键导出本月汇总 (zip) →
                            </a>
                        ) : pendingStores > 0 ? (
                            <div
                                className="text-xs font-mono"
                                style={{ color: 'var(--color-text-dim)' }}
                            >
                                还有{' '}
                                <b style={{ color: 'var(--color-champagne-deep)' }}>
                                    {pendingStores}
                                </b>{' '}
                                家待审 · 审完即可批量导出
                            </div>
                        ) : (
                            <div
                                className="text-xs"
                                style={{ color: 'var(--color-text-dim)' }}
                            >
                                等店长提交后再来
                            </div>
                        )}
                    </div>
                    {/* 进度条 */}
                    {submittedStores > 0 && (
                        <div
                            className="mt-4 h-1 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--color-border-soft)' }}
                        >
                            <div
                                className="h-full transition-all"
                                style={{
                                    width: `${(approvedStoreCount / submittedStores) * 100}%`,
                                    backgroundColor: 'var(--color-forest)',
                                }}
                            />
                        </div>
                    )}
                    {allApproved && (
                        <p
                            className="text-[11px] mt-3 font-mono"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            压缩包内含 {approvedStoreCount} 份 Excel · 文件名{' '}
                            <code
                                className="text-[10px] px-1.5 py-0.5 rounded"
                                style={{
                                    backgroundColor: 'var(--color-bg-page)',
                                    color: 'var(--color-text-mid)',
                                }}
                            >
                                YYYY年MM月 店名 工资单.xlsx
                            </code>
                        </p>
                    )}
                </section>

                {/* Filter card */}
                <section
                    className="rounded-[16px] p-5 mb-6"
                    style={{
                        backgroundColor: 'var(--color-bg-surface)',
                        border: '1px solid var(--color-border-soft)',
                    }}
                >
                    <ReviewFilters
                        periods={periods}
                        stores={stores ?? []}
                        currentPeriodId={periodId}
                        currentStatus={status}
                        currentStoreId={storeIdFilter}
                        countByStatus={countByStatus}
                    />
                </section>

                <section>
                    <div className="flex items-baseline justify-between mb-4">
                        <div
                            className="text-sm"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            <span className="font-mono">{periodLabel}</span>
                            <span style={{ color: 'var(--color-text-faint)' }}>
                                {' · '}
                            </span>
                            {statusLabel(status)}
                        </div>
                        <span
                            className="text-[10px] uppercase tracking-[0.3em] font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / {groups.length} Stores
                        </span>
                    </div>

                    {groups.length === 0 ? (
                        <div
                            className="rounded-[16px] p-10 text-center"
                            style={{
                                backgroundColor: 'var(--color-bg-surface)',
                                border: '1px solid var(--color-border-soft)',
                            }}
                        >
                            <p
                                className="text-sm"
                                style={{ color: 'var(--color-text-dim)' }}>
                                {status === 'submitted'
                                    ? '当前没有待审的整店提交'
                                    : '没有符合条件的店铺'}
                            </p>
                        </div>
                    ) : (
                        <ReviewGroupList
                            groups={groups}
                            periodId={periodId}
                            periodLabel={periodLabel}
                        />
                    )}
                </section>
            </div>
        </main>
    );
}

function statusLabel(s: string): string {
    const map: Record<string, string> = {
        draft: '草稿',
        submitted: '待审',
        approved: '已通过',
        rejected: '已驳回',
        mixed: '混合状态',
        all: '全部',
    };
    return map[s] ?? s;
}

