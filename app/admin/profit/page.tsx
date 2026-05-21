import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { FinanceTable, type StoreInputRow } from './_components/FinanceTable';
import { ProfitPeriodSelector } from './_components/ProfitPeriodSelector';
import { PROFIT_TIERS } from '@/lib/profit';
import { currentYearMonth } from '@/lib/period';

export default async function ProfitPage({
    searchParams,
}: {
    searchParams: Promise<{ period?: string; saved?: string; err?: string }>;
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

    // 门店 + 期
    const { data: stores } = await supabase
        .from('stores')
        .select('id, name, full_name, sort_order')
        .eq('is_active', true)
        .order('sort_order');

    const { data: periods } = await supabase
        .from('payroll_periods')
        .select('id, year_month, status')
        .order('year_month', { ascending: false });

    if (!periods || periods.length === 0 || !stores || stores.length === 0) {
        return (
            <main className="min-h-screen flex items-center justify-center px-4">
                <p className="text-muted">还没有工资期或门店</p>
            </main>
        );
    }

    // 默认 = 当前真实日历月;没有就回退到最新一期
    const currentYM = currentYearMonth();
    const defaultPeriod =
        periods.find((p) => p.year_month === currentYM) ?? periods[0];
    const periodId = sp.period ?? defaultPeriod.id;
    const period = periods.find((p) => p.id === periodId) ?? defaultPeriod;

    // 当月已保存的财务数据(实收 / 支出 / 工资 — 全由老板手填)
    const { data: finances } = await supabase
        .from('store_finances')
        .select('store_id, revenue, expense, wages')
        .eq('period_id', periodId);

    const financesByStore = new Map<
        string,
        { revenue: number; expense: number; wages: number }
    >();
    for (const f of finances ?? []) {
        financesByStore.set(f.store_id, {
            revenue: Number(f.revenue),
            expense: Number(f.expense),
            wages: Number(f.wages ?? 0),
        });
    }

    // 构造当月输入行
    const rows: StoreInputRow[] = stores.map((s) => {
        const f = financesByStore.get(s.id) ?? { revenue: 0, expense: 0, wages: 0 };
        return {
            storeId: s.id,
            storeName: s.name,
            storeFullName: s.full_name ?? null,
            revenue: f.revenue,
            expense: f.expense,
            wages: f.wages,
        };
    });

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
                        / Profit & Commission
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            利润 & 提成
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
                        填月实收 / 月支出 / 月工资 → 自动算月利润 → 按阶梯出店长提成
                    </p>
                </header>

                {sp.saved && (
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
                        {sp.saved}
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

                {/* 月份选择 + 阶梯参考 */}
                <section className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4 mb-6">
                    <div
                        className="rounded-[16px] p-4"
                        style={{
                            backgroundColor: 'var(--color-bg-surface)',
                            border: '1px solid var(--color-border-soft)',
                        }}
                    >
                        <div
                            className="text-[10px] uppercase tracking-[0.3em] font-mono mb-2"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            Month
                        </div>
                        <ProfitPeriodSelector current={period.id} periods={periods} />
                    </div>
                    <div
                        className="rounded-[16px] p-4"
                        style={{
                            backgroundColor: 'var(--color-bg-surface)',
                            border: '1px solid var(--color-border-soft)',
                        }}
                    >
                        <div
                            className="text-[10px] uppercase tracking-[0.3em] font-mono mb-2"
                            style={{ color: 'var(--color-champagne-deep)' }}
                        >
                            / Commission Tiers
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                            {[...PROFIT_TIERS].reverse().map((t) => (
                                <div
                                    key={t.label}
                                    className="rounded-[8px] px-2 py-1.5 text-center"
                                    style={{
                                        backgroundColor: 'var(--color-bg-subtle)',
                                    }}
                                >
                                    <div
                                        className="text-[10px] font-mono"
                                        style={{ color: 'var(--color-text-faint)' }}
                                    >
                                        {t.label.replace('月利润 ', '')}
                                    </div>
                                    <div
                                        className="font-bold font-mono mt-0.5"
                                        style={{ color: 'var(--color-champagne-deep)' }}
                                    >
                                        {(t.rate * 100).toFixed(1)}%
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 编辑表 + 总览 — key 让切月份时 React 重新初始化 useState */}
                <FinanceTable
                    key={period.id}
                    periodId={period.id}
                    periodLabel={period.year_month}
                    rows={rows}
                />

                <p
                    className="text-center text-xs mt-12 font-mono"
                    style={{ color: 'var(--color-text-faint)' }}
                >
                    想看历月趋势 / 各店对比 →{' '}
                    <Link
                        href="/admin/analytics"
                        className="hover:underline"
                        style={{ color: 'var(--color-forest-mid)' }}
                    >
                        利润分析
                    </Link>
                </p>
            </div>
        </main>
    );
}
