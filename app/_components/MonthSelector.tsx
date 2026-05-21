'use client';

import { useRouter } from 'next/navigation';

type Period = {
    year_month: string;
    status: string;
};

const STATUS_LABEL: Record<string, string> = {
    upcoming: '即将开始',
    open: '填报中',
    closed: '已截止',
    archived: '已归档',
};

export function MonthSelector({
    periods,
    current,
}: {
    periods: Period[];
    current: string;
}) {
    const router = useRouter();
    return (
        <select
            value={current}
            onChange={(e) => router.push(`/?month=${e.target.value}`)}
            className="px-3 py-2 rounded-soft border border-line bg-white focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition font-num"
        >
            {periods.map((p) => (
                <option key={p.year_month} value={p.year_month}>
                    {p.year_month} · {STATUS_LABEL[p.status] ?? p.status}
                </option>
            ))}
        </select>
    );
}
