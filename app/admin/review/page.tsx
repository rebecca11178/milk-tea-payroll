import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ReviewFilters } from './_components/ReviewFilters';

const fmtMoney = (v: number | string | null) =>
    `¥${Number(v ?? 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const fmtDate = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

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

    const defaultPeriod = periods.find((p) => p.status === 'open') ?? periods[0];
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
        <main className="min-h-screen px-4 py-8 md:px-8">
            <div className="max-w-6xl mx-auto animate-bubble-pop">
                <header className="mb-6">
                    <Link
                        href="/"
                        className="text-sm text-muted hover:text-brand-deep transition"
                    >
                        ← 返回首页
                    </Link>
                    <h1 className="text-2xl font-bold text-brand-ink mt-1">
                        审核工作台
                    </h1>
                    <p className="text-xs text-muted mt-1">
                        以"店铺"为单位审核 · 一键整店通过 / 驳回 / 改某员工字段
                    </p>
                </header>

                {sp.reviewed && (
                    <div className="bg-brand-soft text-brand-ink rounded-soft p-4 mb-6 animate-bubble-pop">
                        ✅ {sp.reviewed},数据刷新好啦
                    </div>
                )}
                {sp.err && (
                    <div className="bg-strawberry/20 text-red-700 rounded-soft p-4 mb-6 animate-wiggle">
                        ❌ {sp.err}
                    </div>
                )}

                {/* 整月进度 + 批量导出 */}
                <section
                    className={`rounded-bubble p-5 mb-6 shadow-leaf-sm ${
                        allApproved
                            ? 'bg-gradient-to-br from-brand-mist to-brand-soft'
                            : 'bg-white'
                    }`}
                >
                    <div className="flex items-center justify-between flex-wrap gap-4">
                        <div>
                            <div className="text-xs text-muted mb-1">
                                {periodLabel} 整月审核进度
                            </div>
                            {submittedStores === 0 ? (
                                <div className="text-lg text-muted">
                                    本月还没有店提交工资
                                </div>
                            ) : (
                                <div className="text-2xl font-bold text-brand-ink">
                                    {approvedStoreCount} / {submittedStores}{' '}
                                    <span className="text-sm font-normal text-muted">
                                        家提交的店已通过
                                    </span>
                                </div>
                            )}
                        </div>
                        {allApproved ? (
                            <a
                                href={`/api/export/${periodId}`}
                                className="bg-brand hover:bg-brand-deep text-white font-bold px-6 py-3 rounded-bubble shadow-leaf-lg transition animate-bubble-pop"
                                title={`下载本月 ${approvedStoreCount} 家店的工资单压缩包`}
                            >
                                📦 一键导出本月汇总 (zip)
                            </a>
                        ) : pendingStores > 0 ? (
                            <div className="text-sm text-muted">
                                还有 <b className="text-peach">{pendingStores}</b> 家待审 ·
                                审完才能批量导出
                            </div>
                        ) : (
                            <div className="text-sm text-muted">
                                等店长提交后再来
                            </div>
                        )}
                    </div>
                    {/* 进度条 */}
                    {submittedStores > 0 && (
                        <div className="mt-4 h-2 rounded-full bg-line overflow-hidden">
                            <div
                                className="h-full bg-brand transition-all"
                                style={{
                                    width: `${(approvedStoreCount / submittedStores) * 100}%`,
                                }}
                            />
                        </div>
                    )}
                    {allApproved && (
                        <p className="text-xs text-brand-ink mt-3">
                            📦 压缩包内含 {approvedStoreCount} 份 Excel,每家店一份,文件名格式
                            <code className="text-xs bg-white/60 px-1 mx-0.5">YYYY年MM月 店名 工资单.xlsx</code>
                            {' · '}没提交工资的店自动跳过
                        </p>
                    )}
                </section>

                <section className="bg-white rounded-bubble shadow-leaf-sm p-5 mb-6">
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
                    <div className="text-sm text-muted mb-3">
                        {periodLabel} · {statusLabel(status)} · 共 {groups.length} 个店
                    </div>

                    {groups.length === 0 ? (
                        <div className="bg-white rounded-bubble shadow-leaf-sm p-10 text-center">
                            <div className="text-4xl mb-3">🌱</div>
                            <p className="text-muted">
                                {status === 'submitted'
                                    ? '当前没有待审的整店提交 — 喘口气吧'
                                    : '没有符合条件的店铺'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {groups.map((g) => (
                                <Link
                                    key={g.storeId}
                                    href={`/admin/review/${periodId}/${g.storeId}`}
                                    className="block bg-white rounded-bubble shadow-leaf-sm hover:shadow-leaf-lg p-5 transition group"
                                >
                                    <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
                                        <div className="flex items-center gap-3">
                                            <span className="text-2xl">🏪</span>
                                            <div>
                                                <div className="font-semibold text-brand-ink text-lg">
                                                    {g.storeName}
                                                </div>
                                                <div className="text-xs text-muted">
                                                    {g.storeFullName}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <GroupBadge status={g.status} />
                                            <span className="text-brand-deep opacity-0 group-hover:opacity-100 transition">→</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div>
                                            <div className="text-xs text-muted">员工</div>
                                            <div className="font-num font-bold text-brand-ink">
                                                {g.entryCount} 人
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-muted">应发总额</div>
                                            <div className="font-num font-bold text-brand-ink">
                                                {fmtMoney(g.totalPayable)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-muted">实发总额</div>
                                            <div className="font-num font-bold text-brand-deep">
                                                {fmtMoney(g.totalNet)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-muted">提交时间</div>
                                            <div className="text-sm">{fmtDate(g.earliestSubmittedAt)}</div>
                                        </div>
                                    </div>
                                </Link>
                            ))}
                        </div>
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

function GroupBadge({ status }: { status: string }) {
    const map: Record<string, { label: string; cls: string }> = {
        draft: { label: '草稿', cls: 'bg-sunshine/40 text-yellow-800' },
        submitted: { label: '待审', cls: 'bg-peach/30 text-orange-800' },
        approved: { label: '已通过', cls: 'bg-brand-soft text-brand-ink' },
        rejected: { label: '已驳回', cls: 'bg-strawberry/30 text-red-700' },
        mixed: { label: '混合', cls: 'bg-blueberry/30 text-blue-800' },
    };
    const m = map[status] ?? { label: status, cls: 'bg-line text-muted' };
    return (
        <span className={`inline-block text-xs font-medium px-3 py-1 rounded-full ${m.cls}`}>
            {m.label}
        </span>
    );
}
