/**
 * 利润 & 阶梯提成公式
 *
 * 月利润 = 月实收 - 月支出 - 月工资总额
 * 月工资总额由老板在 /admin/profit 页面手动填写(存在 store_finances.wages)
 *
 * 利润管理阶梯参考(给店长发的提成总额 = 月利润 × 阶梯比例):
 *   月利润 ≥ 40000        → 4.0%
 *   月利润 30000 ~ 39999  → 3.0%
 *   月利润 20000 ~ 29999  → 2.5%
 *   月利润 10000 ~ 19999  → 2.0%
 *   月利润 < 10000        → 0%(不发)
 */

export type ProfitTier = {
    label: string;
    min: number;
    max: number;
    rate: number;
};

export const PROFIT_TIERS: ProfitTier[] = [
    { label: '月利润 4万 及以上',   min: 40000, max: Infinity, rate: 0.04 },
    { label: '月利润 3万 ~ 4万',    min: 30000, max: 39999.99, rate: 0.03 },
    { label: '月利润 2万 ~ 3万',    min: 20000, max: 29999.99, rate: 0.025 },
    { label: '月利润 1万 ~ 2万',    min: 10000, max: 19999.99, rate: 0.02 },
    { label: '月利润 不足 1万',     min: 0,     max: 9999.99,  rate: 0 },
];

export function profitBonusRate(profit: number): number {
    if (profit >= 40000) return 0.04;
    if (profit >= 30000) return 0.03;
    if (profit >= 20000) return 0.025;
    if (profit >= 10000) return 0.02;
    return 0;
}

export function profitBonus(profit: number): number {
    return Math.round(profit * profitBonusRate(profit) * 100) / 100;
}

export type StoreProfit = {
    storeId: string;
    storeName: string;
    revenue: number;
    expense: number;
    wages: number;       // 老板手填的月工资总额
    profit: number;      // revenue - expense - wages
    bonusRate: number;   // 阶梯比例
    bonus: number;       // 可发利润管理总额
};

export function computeStoreProfit(input: {
    storeId: string;
    storeName: string;
    revenue: number;
    expense: number;
    wages: number;
}): StoreProfit {
    const { storeId, storeName, revenue, expense, wages } = input;
    const profit = revenue - expense - wages;
    const rate = profitBonusRate(profit);
    const bonus = profitBonus(profit);
    return {
        storeId,
        storeName,
        revenue,
        expense,
        wages,
        profit,
        bonusRate: rate,
        bonus,
    };
}
