import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { BigChart, type GridPoint, type StoreLegend } from './_components/BigChart';
import { SingleStoreChart, type MonthlyPoint } from './_components/SingleStoreChart';
import { StoreSelector } from './_components/StoreSelector';

// 7 色调色板(给门店分配)
const STORE_COLORS = [
    '#10B981', // brand 翠绿
    '#F472B6', // rose 粉
    '#FBBF24', // gold 金
    '#93C5FD', // blueberry 蓝
    '#F9A8D4', // petal 浅粉
    '#059669', // brand-deep 深绿
    '#EC4899', // rose-deep 浓粉
];

export default async function AnalyticsPage({
    searchParams,
}: {
    searchParams: Promise<{ store?: string }>;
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

    const { data: stores } = await supabase
        .from('stores')
        .select('id, name, full_name, sort_order')
        .eq('is_active', true)
        .order('sort_order');

    const { data: periods } = await supabase
        .from('payroll_periods')
        .select('id, year_month')
        .order('year_month', { ascending: true });

    const { data: allFinances } = await supabase
        .from('store_finances')
        .select('period_id, store_id, revenue, expense, wages');

    const finKey = (p: string, s: string) => `${p}|${s}`;
    const finMap = new Map<
        string,
        { revenue: number; expense: number; wages: number }
    >();
    for (const f of allFinances ?? []) {
        finMap.set(finKey(f.period_id, f.store_id), {
            revenue: Number(f.revenue),
            expense: Number(f.expense),
            wages: Number(f.wages ?? 0),
        });
    }

    // 算所有 (period, store) 利润(只保留有任何数据的点)
    const data: GridPoint[] = [];
    for (const p of periods ?? []) {
        for (const s of stores ?? []) {
            const k = finKey(p.id, s.id);
            const fin = finMap.get(k);
            if (!fin) continue;
            if (fin.revenue === 0 && fin.expense === 0 && fin.wages === 0) continue;
            data.push({
                yearMonth: p.year_month,
                storeId: s.id,
                storeName: s.name,
                profit: fin.revenue - fin.expense - fin.wages,
            });
        }
    }

    const monthsWithData = Array.from(new Set(data.map((d) => d.yearMonth))).sort();
    const legend: StoreLegend[] = (stores ?? []).map((s, i) => ({
        storeId: s.id,
        storeName: s.name,
        color: STORE_COLORS[i % STORE_COLORS.length],
    }));

    const currentStoreId = sp.store ?? '';
    const focusedStore = legend.find((s) => s.storeId === currentStoreId);

    function storeMonthly(storeId: string): MonthlyPoint[] {
        return monthsWithData
            .map((m) => {
                const found = data.find(
                    (d) => d.yearMonth === m && d.storeId === storeId,
                );
                if (!found) return null;
                return { yearMonth: m, profit: found.profit };
            })
            .filter((x): x is MonthlyPoint => !!x);
    }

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
                        / Analytics · Profit Trends
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            利润分析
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
                        点不同店看独立趋势,或点「全部对比」看总图
                    </p>
                </header>

                {/* 店铺切换器 */}
                <section className="mb-6">
                    <StoreSelector stores={legend} current={currentStoreId} />
                </section>

                {/* 没数据提示 */}
                {data.length === 0 && (
                    <div
                        className="rounded-[16px] p-10 text-center"
                        style={{
                            backgroundColor: 'var(--color-bg-surface)',
                            border: '1px solid var(--color-border-soft)',
                        }}
                    >
                        <div
                            className="text-[10px] uppercase tracking-[0.3em] font-mono mb-2"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / No Data
                        </div>
                        <p
                            className="text-sm"
                            style={{ color: 'var(--color-text-mid)' }}
                        >
                            还没有任何月份的数据
                        </p>
                        <p
                            className="text-xs mt-2"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            去{' '}
                            <Link
                                href="/admin/profit"
                                className="underline"
                                style={{ color: 'var(--color-forest-mid)' }}
                            >
                                利润 & 提成
                            </Link>{' '}
                            那页填几个月的实收和支出,这里就会有图
                        </p>
                    </div>
                )}

                {/* 全部对比模式 */}
                {data.length > 0 && currentStoreId === '' && (
                    <section className="space-y-6">
                        <BigChart
                            months={monthsWithData}
                            stores={legend}
                            data={data}
                        />

                        <div
                            className="rounded-[12px] p-4 text-xs font-mono"
                            style={{
                                backgroundColor: 'var(--color-bg-subtle)',
                                border: '1px solid var(--color-border-soft)',
                                color: 'var(--color-text-dim)',
                            }}
                        >
                            想看某一家店的独立趋势?点上面的店铺切换器
                        </div>
                    </section>
                )}

                {/* 单店聚焦模式 */}
                {data.length > 0 && focusedStore && (
                    <section>
                        <SingleStoreChart
                            storeName={focusedStore.storeName}
                            color={focusedStore.color}
                            months={storeMonthly(focusedStore.storeId)}
                        />
                    </section>
                )}
            </div>
        </main>
    );
}
