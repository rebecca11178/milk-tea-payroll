'use client';

import { useState, useMemo } from 'react';
import { saveFinancesAction } from '../actions';
import { computeStoreProfit, type StoreProfit } from '@/lib/profit';

export type StoreInputRow = {
    storeId: string;
    storeName: string;
    storeFullName: string | null;
    revenue: number;
    expense: number;
    wages: number;
};

const fmtMoney = (v: number) =>
    `¥${v.toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export function FinanceTable({
    periodId,
    periodLabel,
    rows: initialRows,
}: {
    periodId: string;
    periodLabel: string;
    rows: StoreInputRow[];
}) {
    const [rows, setRows] = useState(initialRows);
    const [saving, setSaving] = useState(false);

    function updateRow(
        storeId: string,
        field: 'revenue' | 'expense' | 'wages',
        val: number,
    ) {
        setRows((prev) =>
            prev.map((r) => (r.storeId === storeId ? { ...r, [field]: val } : r)),
        );
    }

    const computed: StoreProfit[] = useMemo(
        () =>
            rows.map((r) =>
                computeStoreProfit({
                    storeId: r.storeId,
                    storeName: r.storeName,
                    revenue: r.revenue,
                    expense: r.expense,
                    wages: r.wages,
                }),
            ),
        [rows],
    );

    const totals = computed.reduce(
        (acc, c) => {
            acc.revenue += c.revenue;
            acc.expense += c.expense;
            acc.wages += c.wages;
            acc.profit += c.profit;
            acc.bonus += c.bonus;
            return acc;
        },
        { revenue: 0, expense: 0, wages: 0, profit: 0, bonus: 0 },
    );

    return (
        <form action={saveFinancesAction} onSubmit={() => setSaving(true)}>
            <input type="hidden" name="period_id" value={periodId} />

            {/* 总览卡 */}
            <div className="bg-gradient-to-br from-brand-mist via-white to-blossom rounded-pillow p-6 mb-6 shadow-dual ring-1 ring-petal/30">
                <div className="text-xs text-muted mb-3">
                    {periodLabel} · 全部门店汇总
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <BigStat label="总实收" value={fmtMoney(totals.revenue)} />
                    <BigStat label="总支出" value={fmtMoney(totals.expense)} muted />
                    <BigStat label="总工资" value={fmtMoney(totals.wages)} muted />
                    <BigStat
                        label="总利润"
                        value={fmtMoney(totals.profit)}
                        accent={totals.profit >= 0}
                        danger={totals.profit < 0}
                    />
                    <BigStat
                        label="提成可发"
                        value={fmtMoney(totals.bonus)}
                        gold
                    />
                </div>
            </div>

            {/* 编辑表 — 横向滚动适配小屏 */}
            <div className="bg-white rounded-bubble shadow-leaf overflow-hidden mb-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[720px]">
                        <thead>
                            <tr className="bg-brand-mist text-brand-ink">
                                <th className="text-left px-4 py-3 font-medium w-[140px]">门店</th>
                                <th className="text-right px-3 py-3 font-medium w-[160px]">月实收 (¥)</th>
                                <th className="text-right px-3 py-3 font-medium w-[160px]">月支出 (¥)</th>
                                <th className="text-right px-3 py-3 font-medium w-[160px]">月工资 (¥)</th>
                                <th className="text-right px-3 py-3 font-medium">月利润</th>
                                <th className="text-right px-3 py-3 font-medium w-[70px]">档位</th>
                                <th className="text-right px-4 py-3 font-medium">提成可发</th>
                            </tr>
                        </thead>
                        <tbody>
                            {computed.map((c) => {
                                const r = rows.find((x) => x.storeId === c.storeId)!;
                                return (
                                    <tr
                                        key={c.storeId}
                                        className="border-t border-line hover:bg-brand-mist/30 transition"
                                    >
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <span>🏪</span>
                                                <span className="font-medium text-brand-ink">
                                                    {c.storeName}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3">
                                            <MoneyInput
                                                name={`revenue_${c.storeId}`}
                                                value={r.revenue}
                                                onChange={(v) =>
                                                    updateRow(c.storeId, 'revenue', v)
                                                }
                                            />
                                        </td>
                                        <td className="px-3 py-3">
                                            <MoneyInput
                                                name={`expense_${c.storeId}`}
                                                value={r.expense}
                                                onChange={(v) =>
                                                    updateRow(c.storeId, 'expense', v)
                                                }
                                            />
                                        </td>
                                        <td className="px-3 py-3">
                                            <MoneyInput
                                                name={`wages_${c.storeId}`}
                                                value={r.wages}
                                                onChange={(v) =>
                                                    updateRow(c.storeId, 'wages', v)
                                                }
                                            />
                                        </td>
                                        <td
                                            className={`px-3 py-3 text-right font-num font-bold ${
                                                c.profit < 0
                                                    ? 'text-red-600'
                                                    : c.profit < 10000
                                                      ? 'text-muted'
                                                      : 'text-brand-deep'
                                            }`}
                                        >
                                            {fmtMoney(c.profit)}
                                        </td>
                                        <td className="px-3 py-3 text-right">
                                            <span
                                                className={`inline-block text-xs px-1.5 py-0.5 rounded font-medium ${
                                                    c.bonusRate === 0
                                                        ? 'bg-line text-muted'
                                                        : 'bg-gold-mist text-gold-ink'
                                                }`}
                                            >
                                                {(c.bonusRate * 100).toFixed(1)}%
                                            </span>
                                        </td>
                                        <td
                                            className={`px-4 py-3 text-right font-num font-bold ${
                                                c.bonus > 0 ? 'text-gold-deep' : 'text-muted'
                                            }`}
                                        >
                                            {fmtMoney(c.bonus)}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
                <button
                    type="submit"
                    disabled={saving}
                    className="bg-gradient-to-br from-brand to-brand-deep hover:from-brand-deep hover:to-brand-ink text-white font-medium px-6 py-3 rounded-soft shadow-leaf hover:shadow-leaf-lg transition disabled:opacity-50"
                >
                    {saving ? '保存中...' : '💾 保存本月收支'}
                </button>
                <p className="text-xs text-muted">
                    保存后利润和提成会持久化,关页面不会丢
                </p>
            </div>
        </form>
    );
}

function MoneyInput({
    name,
    value,
    onChange,
}: {
    name: string;
    value: number;
    onChange: (v: number) => void;
}) {
    return (
        <input
            type="number"
            name={name}
            value={value}
            step="any"
            min="0"
            inputMode="decimal"
            onChange={(e) =>
                onChange(e.target.value === '' ? 0 : Number(e.target.value))
            }
            onFocus={(e) => e.target.select()}
            className="w-full px-2 py-1.5 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition bg-white text-sm font-num text-right"
        />
    );
}

function BigStat({
    label,
    value,
    muted,
    accent,
    danger,
    gold,
}: {
    label: string;
    value: string;
    muted?: boolean;
    accent?: boolean;
    danger?: boolean;
    gold?: boolean;
}) {
    return (
        <div>
            <div className="text-xs text-muted mb-1">{label}</div>
            <div
                className={`font-num font-bold text-xl ${
                    danger
                        ? 'text-red-600'
                        : gold
                          ? 'text-gold-deep'
                          : accent
                            ? 'text-brand-deep'
                            : muted
                              ? 'text-muted'
                              : 'text-brand-ink'
                }`}
            >
                {value}
            </div>
        </div>
    );
}
