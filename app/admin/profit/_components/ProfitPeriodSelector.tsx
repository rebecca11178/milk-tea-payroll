'use client';

import { useRouter } from 'next/navigation';

export function ProfitPeriodSelector({
    current,
    periods,
}: {
    current: string;
    periods: { id: string; year_month: string; status: string }[];
}) {
    const router = useRouter();
    return (
        <select
            value={current}
            onChange={(e) => router.push(`/admin/profit?period=${e.target.value}`)}
            className="w-full px-3 py-2 rounded-soft border border-line bg-white focus:border-brand outline-none font-num text-sm"
        >
            {periods.map((p) => (
                <option key={p.id} value={p.id}>
                    {p.year_month}
                </option>
            ))}
        </select>
    );
}
