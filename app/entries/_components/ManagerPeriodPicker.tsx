'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

const YEARS = Array.from({ length: 50 }, (_, i) => 2026 + i); // 2026 ~ 2075
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function parse(ym: string): { y: number; m: number } {
    const match = ym.match(/^(\d{4})-(\d{2})$/);
    if (match) return { y: Number(match[1]), m: Number(match[2]) };
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1 };
}

export function ManagerPeriodPicker({ current }: { current: string }) {
    const router = useRouter();
    const init = parse(current);
    const [year, setYear] = useState(init.y);
    const [month, setMonth] = useState(init.m);

    function go(y: number, m: number) {
        const ym = `${y}-${String(m).padStart(2, '0')}`;
        router.push(`/entries?month=${ym}`);
    }

    function onYearChange(y: number) {
        setYear(y);
        go(y, month);
    }

    function onMonthChange(m: number) {
        setMonth(m);
        go(year, m);
    }

    const selectCls =
        'px-3 py-2 rounded-soft border border-line bg-white focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition font-num text-sm cursor-pointer';

    return (
        <div className="flex items-center gap-2 flex-wrap">
            <select
                value={year}
                onChange={(e) => onYearChange(Number(e.target.value))}
                className={selectCls}
                aria-label="选择年份"
            >
                {YEARS.map((y) => (
                    <option key={y} value={y}>
                        {y} 年
                    </option>
                ))}
            </select>
            <select
                value={month}
                onChange={(e) => onMonthChange(Number(e.target.value))}
                className={selectCls}
                aria-label="选择月份"
            >
                {MONTHS.map((m) => (
                    <option key={m} value={m}>
                        {m} 月
                    </option>
                ))}
            </select>
        </div>
    );
}
