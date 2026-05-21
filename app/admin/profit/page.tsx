import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { FinanceTable, type StoreInputRow } from './_components/FinanceTable';
import { ProfitPeriodSelector } from './_components/ProfitPeriodSelector';
import { PROFIT_TIERS } from '@/lib/profit';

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

    const periodId = sp.period ?? periods[0].id;
    const period = periods.find((p) => p.id === periodId) ?? periods[0];

    // 当月已通过工资总额 (按店聚合)
    const { data: wageEntries } = await supabase
        .from('payroll_entries')
        .select('store_id, total_payable')
        .eq('period_id', periodId)
        .eq('status', 'approved');

    const wagesByStore = new Map<string, number>();
    for (const e of wageEntries ?? []) {
        wagesByStore.set(
            e.store_id,
            (wagesByStore.get(e.store_id) ?? 0) + Number(e.total_payable),
        );
    }

    // 当月已保存的财务数据
    const { data: finances } = await supabase
        .from('store_finances')
        .select('store_id, revenue, expense')
        .eq('period_id', periodId);

    const financesByStore = new Map<
        string,
        { revenue: number; expense: number }
    >();
    for (const f of finances ?? []) {
        financesByStore.set(f.store_id, {
            revenue: Number(f.revenue),
            expense: Number(f.expense),
        });
    }

    // 构造当月输入行
    const rows: StoreInputRow[] = stores.map((s) => {
        const f = financesByStore.get(s.id) ?? { revenue: 0, expense: 0 };
        const wages = wagesByStore.get(s.id) ?? 0;
        return {
            storeId: s.id,
            storeName: s.name,
            storeFullName: s.full_name ?? null,
            revenue: f.revenue,
            expense: f.expense,
            wages,
        };
    });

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
                        💰 利润 & 提成计算器
                    </h1>
                    <p className="text-xs text-muted mt-1">
                        填月实收 / 月支出 → 自动算月利润 → 按阶梯出店长提成
                    </p>
                </header>

                {sp.saved && (
                    <div className="bg-brand-soft text-brand-ink rounded-soft p-4 mb-6 animate-bubble-pop">
                        ✅ {sp.saved}
                    </div>
                )}
                {sp.err && (
                    <div className="bg-strawberry/20 text-red-700 rounded-soft p-4 mb-6 animate-wiggle">
                        ❌ {sp.err}
                    </div>
                )}

                {/* 月份选择 + 阶梯参考 */}
                <section className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 mb-6">
                    <div className="bg-white rounded-bubble shadow-leaf-sm p-4">
                        <div className="text-xs text-muted mb-2">查看月份</div>
                        <ProfitPeriodSelector current={period.id} periods={periods} />
                    </div>
                    <div className="bg-gradient-to-br from-gold-mist via-blossom to-petal/40 rounded-bubble p-4 shadow-petal ring-1 ring-gold/30">
                        <div className="text-xs font-semibold text-gold-ink mb-2">
                            💡 利润管理阶梯参考
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                            {[...PROFIT_TIERS].reverse().map((t) => (
                                <div
                                    key={t.label}
                                    className="bg-white/60 rounded-soft px-2 py-1.5 text-center"
                                >
                                    <div className="text-muted text-[10px]">{t.label.replace('月利润 ', '')}</div>
                                    <div className="font-num font-bold text-gold-deep mt-0.5">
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

                <p className="text-center text-muted text-sm mt-12">
                    📊 想看历月趋势 / 各店对比?去 <Link href="/admin/analytics" className="text-brand-deep hover:underline">利润分析</Link> 那页
                </p>
            </div>
        </main>
    );
}
