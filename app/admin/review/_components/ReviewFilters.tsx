'use client';

import { useRouter, useSearchParams } from 'next/navigation';

type Period = { id: string; year_month: string; status: string };
type Store = { id: string; name: string };

const STATUS_TABS: { key: string; label: string }[] = [
    { key: 'submitted', label: '待审' },
    { key: 'approved', label: '已通过' },
    { key: 'rejected', label: '已驳回' },
    { key: 'all', label: '全部' },
];

export function ReviewFilters({
    periods,
    stores,
    currentPeriodId,
    currentStatus,
    currentStoreId,
    countByStatus,
}: {
    periods: Period[];
    stores: Store[];
    currentPeriodId: string;
    currentStatus: string;
    currentStoreId: string;
    countByStatus: Record<string, number>;
}) {
    const router = useRouter();
    const sp = useSearchParams();

    function setParam(key: string, value: string) {
        const params = new URLSearchParams(sp.toString());
        if (value === '') params.delete(key);
        else params.set(key, value);
        router.push(`/admin/review?${params.toString()}`);
    }

    return (
        <div className="space-y-3">
            {/* 工资期 + 门店 */}
            <div className="flex flex-wrap items-end gap-4">
                <div>
                    <div className="text-xs text-muted mb-1">工资期</div>
                    <select
                        value={currentPeriodId}
                        onChange={(e) => setParam('period', e.target.value)}
                        className="px-3 py-2 rounded-soft border border-line bg-white focus:border-brand outline-none font-num text-sm"
                    >
                        {periods.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.year_month}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <div className="text-xs text-muted mb-1">门店</div>
                    <select
                        value={currentStoreId}
                        onChange={(e) => setParam('store', e.target.value)}
                        className="px-3 py-2 rounded-soft border border-line bg-white focus:border-brand outline-none text-sm"
                    >
                        <option value="">全部门店</option>
                        {stores.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* 状态 tabs */}
            <div className="flex gap-2 flex-wrap">
                {STATUS_TABS.map((t) => {
                    const active = currentStatus === t.key;
                    const count = t.key === 'all'
                        ? Object.values(countByStatus).reduce((a, b) => a + b, 0)
                        : countByStatus[t.key] ?? 0;
                    return (
                        <button
                            key={t.key}
                            onClick={() => setParam('status', t.key)}
                            className={`px-4 py-2 rounded-soft text-sm font-medium transition ${
                                active
                                    ? 'bg-brand text-white shadow-leaf'
                                    : 'bg-white text-muted hover:bg-brand-mist'
                            }`}
                        >
                            {t.label}
                            <span
                                className={`ml-1.5 text-xs ${
                                    active ? 'opacity-80' : 'text-brand-deep'
                                }`}
                            >
                                {count}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
