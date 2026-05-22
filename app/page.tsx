import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MonthSelector } from './_components/MonthSelector';
import { GoldText } from './_components/GoldText';
import { currentYearMonth } from '@/lib/period';
import { EnablePushButton } from './_components/EnablePushButton';

type StoreRow = { id: string; name: string; full_name: string; sort_order: number };

const fmtMoney = (v: number) =>
    `¥${v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function HomePage({
    searchParams,
}: {
    searchParams: Promise<{ month?: string }>;
}) {
    const sp = await searchParams;
    const supabase = await createClient();

    // 1. 鉴权
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    // 2. 用户档案 + 所属门店名(店长才有 store)
    const { data: profile } = await supabase
        .from('users')
        .select('id, name, role, store_id')
        .eq('id', user.id)
        .single();

    let ownStoreName: string | null = null;
    if (profile?.store_id) {
        const { data: ownStore } = await supabase
            .from('stores')
            .select('name')
            .eq('id', profile.store_id)
            .single();
        ownStoreName = ownStore?.name ?? null;
    }

    // 3. 工资期列表(用作月份选择)
    const { data: periods } = await supabase
        .from('payroll_periods')
        .select('id, year_month, status, open_date, close_date, standard_attendance_days')
        .order('year_month', { ascending: false });

    if (!periods || periods.length === 0) {
        return <EmptyState role={profile?.role} name={profile?.name} />;
    }

    // 4. 选定月份(默认 = 当前真实日历月;没有就回退到最新一期)
    const currentYM = currentYearMonth();
    const defaultMonth =
        periods.find((p) => p.year_month === currentYM)?.year_month ??
        periods[0].year_month;
    const selectedMonth = sp.month ?? defaultMonth;
    const selectedPeriod =
        periods.find((p) => p.year_month === selectedMonth) ?? periods[0];

    // 5. 可见门店:老板看 7 家,店长看自己那家
    const { data: stores } = await supabase
        .from('stores')
        .select('id, name, full_name, sort_order')
        .order('sort_order');

    const visibleStores: StoreRow[] =
        profile?.role === 'boss'
            ? (stores ?? [])
            : (stores ?? []).filter((s) => s.id === profile?.store_id);

    // 6. 当月 entries(RLS 自动按角色过滤)
    const { data: entries } = await supabase
        .from('payroll_entries')
        .select('store_id, total_payable, net_pay, status')
        .eq('period_id', selectedPeriod.id);

    // 聚合每店总额
    type Agg = { count: number; payable: number; net: number; pending: number };
    const aggByStore = new Map<string, Agg>();
    for (const e of entries ?? []) {
        const a = aggByStore.get(e.store_id) ?? {
            count: 0,
            payable: 0,
            net: 0,
            pending: 0,
        };
        a.count += 1;
        a.payable += Number(e.total_payable ?? 0);
        a.net += Number(e.net_pay ?? 0);
        if (e.status !== 'approved') a.pending += 1;
        aggByStore.set(e.store_id, a);
    }

    // 总览(所有可见店合计)
    const grand = visibleStores.reduce(
        (acc, s) => {
            const a = aggByStore.get(s.id) ?? { count: 0, payable: 0, net: 0, pending: 0 };
            acc.count += a.count;
            acc.payable += a.payable;
            acc.net += a.net;
            acc.pending += a.pending;
            return acc;
        },
        { count: 0, payable: 0, net: 0, pending: 0 },
    );

    const roleLabel = profile?.role === 'boss' ? '老板' : `${ownStoreName ?? ''}店长`;

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-6xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                {/* === 顶部品牌头 — 编辑感 === */}
                <section className="mb-10">
                    <div
                        className="text-[10px] uppercase tracking-[0.4em]"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Dashboard · {selectedMonth}
                    </div>
                    <div className="flex items-baseline gap-4 mt-2">
                        <h1
                            className="brand-wordmark text-4xl md:text-5xl"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            BAOFU
                        </h1>
                        <div
                            className="h-px flex-1"
                            style={{ background: 'var(--color-border-strong)' }}
                        />
                        <span
                            className="text-xs uppercase tracking-widest font-mono"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            {roleLabel}
                        </span>
                    </div>
                    <p
                        className="mt-3 text-sm"
                        style={{ color: 'var(--color-text-mid)' }}
                    >
                        欢迎回来,{profile?.name ?? ''}
                        {profile?.role === 'manager' && (
                            <Link
                                href={`/entries?month=${selectedMonth}`}
                                className="ml-4 inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
                                style={{ color: 'var(--color-forest-mid)' }}
                            >
                                本月填报 →
                            </Link>
                        )}
                    </p>
                </section>

                {/* === 月份 + 4 项 stat === */}
                <section className="mb-10">
                    <div className="flex items-end justify-between mb-4 flex-wrap gap-3">
                        <div>
                            <div
                                className="text-[10px] uppercase tracking-[0.3em] mb-1.5"
                                style={{ color: 'var(--color-text-faint)' }}
                            >
                                Month
                            </div>
                            <MonthSelector
                                periods={periods}
                                current={selectedMonth}
                            />
                        </div>
                        <div
                            className="text-xs font-mono"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            {selectedPeriod.open_date} → {selectedPeriod.close_date}
                        </div>
                    </div>

                    {/* 4 项 stat — 仪表盘风 */}
                    <div
                        className="rounded-[16px] grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x"
                        style={{
                            backgroundColor: 'var(--color-bg-surface)',
                            border: '1px solid var(--color-border-soft)',
                            boxShadow: 'var(--shadow-soft)',
                            borderColor: 'var(--color-border-soft)',
                        }}
                    >
                        <StatTile
                            label="EMPLOYEES"
                            value={`${grand.count}`}
                            unit="人"
                        />
                        <StatTile
                            label="PAYABLE"
                            value={fmtMoney(grand.payable)}
                            big
                        />
                        <StatTile
                            label="NET PAY"
                            value={fmtMoney(grand.net)}
                            big
                            accent
                        />
                        <StatTile
                            label="PENDING"
                            value={`${grand.pending}`}
                            unit="条"
                            warn={grand.pending > 0}
                        />
                    </div>
                </section>

                {/* === 各店明细 === */}
                <section>
                    <div className="flex items-baseline justify-between mb-5">
                        <h3
                            className="text-sm font-semibold tracking-wide"
                            style={{ color: 'var(--color-text-strong)' }}
                        >
                            {profile?.role === 'boss'
                                ? `${visibleStores.length} 家门店`
                                : ownStoreName}
                        </h3>
                        <span
                            className="text-[10px] uppercase tracking-[0.3em] font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / Stores
                        </span>
                    </div>

                    {entries && entries.length === 0 ? (
                        <div
                            className="rounded-[16px] p-10 text-center"
                            style={{
                                backgroundColor: 'var(--color-bg-surface)',
                                border: '1px solid var(--color-border-soft)',
                            }}
                        >
                            <div
                                className="text-sm"
                                style={{ color: 'var(--color-text-dim)' }}
                            >
                                {selectedMonth} 还没有人提交工资条
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {visibleStores.map((s) => {
                                    const a = aggByStore.get(s.id) ?? {
                                        count: 0,
                                        payable: 0,
                                        net: 0,
                                        pending: 0,
                                    };
                                    const empty = a.count === 0;
                                    return (
                                        <Link
                                            key={s.id}
                                            href={`/stores/${s.id}`}
                                            className="card-hover rounded-[16px] p-5 block"
                                            style={{
                                                backgroundColor:
                                                    'var(--color-bg-surface)',
                                                border:
                                                    '1px solid var(--color-border-soft)',
                                            }}
                                        >
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center gap-3">
                                                    <span className="text-xl">🧋</span>
                                                    <div>
                                                        <div
                                                            className="font-semibold text-sm"
                                                            style={{
                                                                color: 'var(--color-text-strong)',
                                                            }}
                                                        >
                                                            {s.name}
                                                        </div>
                                                        <div
                                                            className="text-[11px] mt-0.5"
                                                            style={{
                                                                color: 'var(--color-text-faint)',
                                                            }}
                                                        >
                                                            {s.full_name}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div
                                                    className="text-[11px] font-mono"
                                                    style={{
                                                        color: 'var(--color-text-dim)',
                                                    }}
                                                >
                                                    {a.count} 人
                                                </div>
                                            </div>

                                            {empty ? (
                                                <div
                                                    className="text-xs py-3"
                                                    style={{
                                                        color: 'var(--color-text-faint)',
                                                    }}
                                                >
                                                    — 本月还没提交 —
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-2 gap-3 pt-3 border-t" style={{ borderColor: 'var(--color-border-soft)' }}>
                                                    <div>
                                                        <div
                                                            className="text-[10px] uppercase tracking-[0.2em]"
                                                            style={{
                                                                color: 'var(--color-text-faint)',
                                                            }}
                                                        >
                                                            Payable
                                                        </div>
                                                        <div
                                                            className="text-lg font-bold mt-0.5 font-mono"
                                                            style={{
                                                                color: 'var(--color-text-strong)',
                                                            }}
                                                        >
                                                            {fmtMoney(a.payable)}
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div
                                                            className="text-[10px] uppercase tracking-[0.2em]"
                                                            style={{
                                                                color: 'var(--color-text-faint)',
                                                            }}
                                                        >
                                                            Net Pay
                                                        </div>
                                                        <div
                                                            className="text-lg font-bold mt-0.5 font-mono"
                                                            style={{
                                                                color: 'var(--color-forest-mid)',
                                                            }}
                                                        >
                                                            {fmtMoney(a.net)}
                                                        </div>
                                                    </div>
                                                    {a.pending > 0 && (
                                                        <div
                                                            className="col-span-2 text-[11px] font-mono mt-1"
                                                            style={{
                                                                color: 'var(--color-champagne-deep)',
                                                            }}
                                                        >
                                                            ⚠ {a.pending} 条待审核
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>

                            {/* 老板专属:门店快速跳转 — 文字 chip 列表 */}
                            {profile?.role === 'boss' && (
                                <div className="mt-10">
                                    <div
                                        className="text-[10px] uppercase tracking-[0.3em] mb-3"
                                        style={{ color: 'var(--color-text-faint)' }}
                                    >
                                        / Quick Jump
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {visibleStores.map((s) => (
                                            <Link
                                                key={s.id}
                                                href={`/stores/${s.id}`}
                                                className="rounded-[8px] px-4 py-2 text-sm transition"
                                                style={{
                                                    backgroundColor:
                                                        'var(--color-bg-surface)',
                                                    border:
                                                        '1px solid var(--color-border-soft)',
                                                    color: 'var(--color-text-strong)',
                                                }}
                                            >
                                                <span className="mr-2">🧋</span>
                                                {s.name}
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </section>

                {/* 通知 + 设置 */}
                <section
                    className="mt-12 pt-6 border-t"
                    style={{ borderColor: 'var(--color-border-soft)' }}
                >
                    <div
                        className="text-[10px] uppercase tracking-[0.3em] font-mono mb-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Notifications
                    </div>
                    <EnablePushButton />
                </section>

                {/* 底部 footer line */}
                <div
                    className="mt-12 pt-6 border-t flex items-center justify-between text-[10px] uppercase tracking-[0.3em]"
                    style={{
                        borderColor: 'var(--color-border-soft)',
                        color: 'var(--color-text-faint)',
                    }}
                >
                    <span>/ © 暴富 2026</span>
                    <span className="font-mono">
                        {profile?.role === 'boss'
                            ? "You're the milk to my tea"
                            : '越努力越幸运'}
                    </span>
                </div>
            </div>
        </main>
    );
}

function StatTile({
    label,
    value,
    unit,
    big,
    accent,
    warn,
}: {
    label: string;
    value: string;
    unit?: string;
    big?: boolean;
    accent?: boolean;
    warn?: boolean;
}) {
    const valueColor = warn
        ? 'var(--color-champagne-deep)'
        : accent
        ? 'var(--color-forest-mid)'
        : 'var(--color-text-strong)';
    return (
        <div className="p-5" style={{ borderColor: 'var(--color-border-soft)' }}>
            <div
                className="text-[10px] uppercase tracking-[0.3em] mb-2 font-mono"
                style={{ color: 'var(--color-text-faint)' }}
            >
                {label}
            </div>
            <div
                className={`font-bold ${big ? 'text-2xl' : 'text-2xl'} font-mono`}
                style={{ color: valueColor }}
            >
                {value}
                {unit && (
                    <span
                        className="text-sm ml-1 font-normal"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        {unit}
                    </span>
                )}
            </div>
        </div>
    );
}

function EmptyState({ role, name }: { role?: string; name?: string }) {
    return (
        <main
            className="min-h-screen flex items-center justify-center px-4"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="text-center max-w-md">
                <div
                    className="text-[10px] uppercase tracking-[0.4em] mb-3"
                    style={{ color: 'var(--color-text-faint)' }}
                >
                    / No Data
                </div>
                <h2
                    className="brand-wordmark text-4xl mb-3"
                    style={{ color: 'var(--color-forest)' }}
                >
                    BAOFU
                </h2>
                <p
                    className="text-sm"
                    style={{ color: 'var(--color-text-mid)' }}
                >
                    欢迎,{name ?? ''}
                </p>
                <p
                    className="text-xs mt-3"
                    style={{ color: 'var(--color-text-dim)' }}
                >
                    {role === 'boss'
                        ? '还没有工资期,去 Supabase 后台添加'
                        : '还没有工资期,等老板配置后即可填报'}
                </p>
            </div>
        </main>
    );
}
