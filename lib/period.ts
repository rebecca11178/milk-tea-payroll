/**
 * 工资期 helper
 *   - getOrCreatePeriod(yearMonth): 找到就返回;找不到就用 service_role 自动建一个 status=open 的
 *   - 这样店长选任何月份,系统都能跟上,永远不用手动后台加年份
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type Period = {
    id: string;
    year_month: string;
    status: string;
    standard_attendance_days: number;
    open_date: string;
    close_date: string;
};

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/** 把 "YYYY-MM" 拆成 [year, month](month 是 1-12) */
function parseYM(yearMonth: string): [number, number] | null {
    const m = yearMonth.match(/^(\d{4})-(\d{2})$/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    return [y, mo];
}

/**
 * 默认填报窗口:本月 20 号开放 → 下月 15 号截止
 * 例:5 月的工资 → open 5-20, close 6-15
 *     12 月的工资 → open 12-20, close 1-15(明年)
 */
function defaultWindow(year: number, month: number) {
    let nextY = year;
    let nextM = month + 1;
    if (nextM > 12) {
        nextM = 1;
        nextY += 1;
    }
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
        open_date: `${year}-${pad(month)}-20`,     // 本月 20 号开放
        close_date: `${nextY}-${pad(nextM)}-15`,    // 下月 15 号截止
    };
}

/** 用 service_role 把某期升级成 open(不管原本啥状态)*/
async function upgradeToOpen(periodId: string): Promise<void> {
    await fetch(`${SUPABASE_URL}/rest/v1/payroll_periods?id=eq.${periodId}`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            apikey: SERVICE_KEY,
            Authorization: `Bearer ${SERVICE_KEY}`,
            Prefer: 'return=minimal',
        },
        body: JSON.stringify({ status: 'open' }),
    });
}

export async function getOrCreatePeriod(
    supabase: SupabaseClient,
    yearMonth: string,
): Promise<Period | null> {
    const parsed = parseYM(yearMonth);
    if (!parsed) return null;
    const [year, month] = parsed;

    // 先查
    const { data: existing } = await supabase
        .from('payroll_periods')
        .select('id, year_month, status, standard_attendance_days, open_date, close_date')
        .eq('year_month', yearMonth)
        .maybeSingle();

    if (existing) {
        // 存量期如果不是 open,顺手升级一下(店长才能填报)
        if (existing.status !== 'open') {
            await upgradeToOpen(existing.id);
            (existing as Period).status = 'open';
        }
        return existing as Period;
    }

    // 不存在,用 service_role 建一个 open 状态的
    const { open_date, close_date } = defaultWindow(year, month);
    const res = await fetch(`${SUPABASE_URL}/rest/v1/payroll_periods`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: SERVICE_KEY,
            Authorization: `Bearer ${SERVICE_KEY}`,
            Prefer: 'return=representation',
        },
        body: JSON.stringify({
            year_month: yearMonth,
            standard_attendance_days: 26,
            open_date,
            close_date,
            status: 'open',
        }),
    });

    if (!res.ok) {
        console.error('[ensurePeriod] failed:', await res.text());
        return null;
    }

    const rows = await res.json();
    return (Array.isArray(rows) ? rows[0] : rows) as Period;
}

/** 当前日历月,YYYY-MM */
export function currentYearMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * 2026-05 起,"利润管理"字段只能由老板填写。
 * 之前的月份(2026-04 等历史)保持原来店长可填的行为。
 * YYYY-MM 字符串可以直接字典序比较。
 */
export const PROFIT_MGMT_BOSS_ONLY_FROM = '2026-05';

export function isProfitManagementBossOnly(yearMonth: string): boolean {
    return yearMonth >= PROFIT_MGMT_BOSS_ONLY_FROM;
}
