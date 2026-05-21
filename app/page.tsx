import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MonthSelector } from './_components/MonthSelector';
import { GoldText } from './_components/GoldText';
import { currentYearMonth } from '@/lib/period';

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
        <main className="min-h-screen px-4 py-8 md:px-8">
            <div className="max-w-5xl mx-auto animate-bubble-pop">
                {/* 欢迎语 — 双色板块冲撞 */}
                <section className="grid grid-cols-1 md:grid-cols-[3fr_2fr] gap-3 mb-8">
                    {/* 左板:绿色主块 */}
                    <div className="bg-gradient-to-br from-brand-soft via-brand-mist to-brand-bud rounded-pillow p-7 shadow-leaf relative overflow-hidden ring-1 ring-brand/15">
                        <div className="absolute -top-3 -right-3 text-5xl opacity-20 animate-drift-slow pointer-events-none select-none">🍃</div>
                        <div className="absolute bottom-3 right-4 text-xl animate-sparkle pointer-events-none select-none">✨</div>
                        <div className="flex items-center gap-3 mb-2 flex-wrap relative">
                            <h2 className="text-3xl font-bold text-brand-ink">
                                欢迎回来,{profile?.name ?? '小伙伴'} 👋
                            </h2>
                            <span className="bg-gradient-to-br from-brand to-brand-deep text-white text-xs font-medium px-3 py-1 rounded-full shadow-leaf-sm">
                                {roleLabel}
                            </span>
                        </div>
                        <p className="text-brand-ink/70 relative">
                            来到{' '}
                            <GoldText className="text-base">暴富</GoldText>
                            奶茶店,今天也辛苦你了 🌱
                        </p>

                        {/* 店长专属:填报入口 */}
                        {profile?.role === 'manager' && (
                            <Link
                                href="/entries"
                                className="group inline-flex items-center gap-2 mt-5 bg-gradient-to-br from-brand to-brand-deep hover:from-brand-deep hover:to-brand-ink text-white font-medium px-5 py-3 rounded-soft shadow-leaf hover:shadow-leaf-lg transition relative"
                            >
                                <span>📝 本月填报名册</span>
                                <span className="transition-transform group-hover:translate-x-1">→</span>
                            </Link>
                        )}
                    </div>

                    {/* 右板:粉金"今日运势"卡 — 颜色冲撞 */}
                    <div className="bg-gradient-to-br from-blossom via-petal/60 to-rose/30 rounded-pillow p-6 shadow-petal-lg relative overflow-hidden ring-1 ring-rose/40">
                        {/* 漂浮装饰 */}
                        <div className="absolute -top-6 -right-2 text-6xl opacity-25 animate-drift pointer-events-none select-none">💰</div>
                        <div className="absolute top-2 left-3 text-base animate-sparkle pointer-events-none select-none">✨</div>
                        <div className="absolute bottom-2 right-12 text-sm animate-sparkle pointer-events-none select-none" style={{ animationDelay: '0.8s' }}>✨</div>

                        {/* 倾斜小贴纸 */}
                        <div className="inline-block bg-gradient-to-br from-gold-sunny to-gold-deep text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-tilt shadow-leaf-sm">
                            今日运势
                        </div>

                        <div className="mt-3 text-4xl font-extrabold leading-tight flex items-baseline gap-2 flex-wrap">
                            <GoldText className="text-5xl drop-shadow-md">暴富</GoldText>
                            <span className="text-2xl animate-coin">💰</span>
                        </div>

                        <p className="text-rose-ink/80 mt-3 text-sm font-medium relative">
                            🌸 每张工资单都会带来好运
                        </p>
                    </div>
                </section>

                {/* 月份选择 + 总览 */}
                <section className="mb-8">
                    <div className="flex items-end justify-between mb-4 flex-wrap gap-3">
                        <div>
                            <div className="text-xs text-muted mb-1">查看月份</div>
                            <MonthSelector
                                periods={periods}
                                current={selectedMonth}
                            />
                        </div>
                        <div className="text-xs text-muted">
                            应出勤:{selectedPeriod.standard_attendance_days} 天
                            &nbsp;·&nbsp;
                            填报窗口:{selectedPeriod.open_date} → {selectedPeriod.close_date}
                        </div>
                    </div>

                    {/* 总览卡 */}
                    <div className="bg-white rounded-bubble shadow-leaf p-6 grid grid-cols-2 md:grid-cols-4 gap-4">
                        <StatTile
                            label="员工数"
                            value={`${grand.count}`}
                            unit="人"
                        />
                        <StatTile
                            label="应发总额"
                            value={fmtMoney(grand.payable)}
                            big
                        />
                        <StatTile
                            label="实发总额"
                            value={fmtMoney(grand.net)}
                            big
                            accent
                        />
                        <StatTile
                            label="未审核"
                            value={`${grand.pending}`}
                            unit="条"
                            warn={grand.pending > 0}
                        />
                    </div>
                </section>

                {/* 各店明细 */}
                <section>
                    <h3 className="text-lg font-semibold text-brand-ink mb-3">
                        {profile?.role === 'boss' ? `${visibleStores.length} 家门店` : ownStoreName}
                        <span className="text-muted font-normal text-sm ml-2">
                            · {selectedMonth} 月度汇总
                        </span>
                    </h3>

                    {entries && entries.length === 0 ? (
                        <div className="bg-white rounded-bubble shadow-leaf-sm p-8 text-center">
                            <div className="text-4xl mb-2">🌱</div>
                            <div className="text-muted">
                                {selectedMonth} 还没有人提交工资条
                            </div>
                            {profile?.role === 'manager' &&
                                selectedPeriod.status === 'open' && (
                                    <p className="text-xs text-muted mt-3">
                                        填报页正在做,做好后就能从这里进
                                    </p>
                                )}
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
                                        className="group bg-white rounded-bubble shadow-leaf-sm p-5 hover:shadow-petal-lg hover:-translate-y-0.5 transition-all block ring-1 ring-transparent hover:ring-petal/40"
                                    >
                                        <div className="flex items-center justify-between mb-3">
                                            <div className="flex items-center gap-2">
                                                <span className="text-2xl">🏪</span>
                                                <div>
                                                    <div className="font-semibold text-brand-ink">
                                                        {s.name}
                                                    </div>
                                                    <div className="text-xs text-muted">
                                                        {s.full_name}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 text-xs text-muted">
                                                <span>{a.count} 人</span>
                                                <span className="text-brand-deep opacity-0 group-hover:opacity-100 transition">→</span>
                                            </div>
                                        </div>

                                        {empty ? (
                                            <div className="text-sm text-muted py-3">
                                                — 本月还没提交 —
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-2 gap-3 pt-2">
                                                <div>
                                                    <div className="text-xs text-muted">应发</div>
                                                    <div className="text-lg font-num font-bold text-brand-ink">
                                                        {fmtMoney(a.payable)}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-xs text-muted">实发</div>
                                                    <div className="text-lg font-num font-bold text-brand-deep">
                                                        {fmtMoney(a.net)}
                                                    </div>
                                                </div>
                                                {a.pending > 0 && (
                                                    <div className="col-span-2 text-xs text-peach mt-1">
                                                        ⚠ {a.pending} 条待审核
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>

                        {/* 老板专属:门店快速跳转(简版) */}
                        {profile?.role === 'boss' && (
                            <div className="mt-8">
                                <h3 className="text-sm font-semibold text-muted mb-3">
                                    所有门店 — 点击查看详情
                                </h3>
                                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                                    {visibleStores.map((s, i) => (
                                        <Link
                                            key={s.id}
                                            href={`/stores/${s.id}`}
                                            className={`rounded-bubble p-3 text-center transition-all hover:-translate-y-1 hover:shadow-petal ${
                                                i % 2 === 0
                                                    ? 'bg-brand-mist hover:bg-brand-soft'
                                                    : 'bg-blossom hover:bg-petal'
                                            }`}
                                        >
                                            <div className="text-xl">🏪</div>
                                            <div className="text-sm font-medium text-brand-ink mt-1">
                                                {s.name}
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}
                        </>
                    )}
                </section>

                <p className="text-center text-muted text-sm mt-12">
                    {profile?.role === 'boss' ? (
                        <>
                            ✨ <span className="italic font-medium text-brand-ink">You&rsquo;re the milk to my tea.</span> 🧋
                        </>
                    ) : (
                        <>
                            ✨ <span className="font-medium text-brand-ink">越努力越幸运!</span>
                        </>
                    )}
                </p>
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
    const valueCls = big
        ? 'text-2xl font-num font-bold'
        : 'text-2xl font-num font-bold';
    const colorCls = warn
        ? 'text-peach'
        : accent
        ? 'text-brand-deep'
        : 'text-brand-ink';
    return (
        <div>
            <div className="text-xs text-muted mb-1">{label}</div>
            <div className={`${valueCls} ${colorCls}`}>
                {value}
                {unit && <span className="text-sm text-muted ml-1 font-normal">{unit}</span>}
            </div>
        </div>
    );
}

function EmptyState({ role, name }: { role?: string; name?: string }) {
    return (
        <main className="min-h-screen flex items-center justify-center px-4">
            <div className="text-center">
                <div className="text-5xl mb-4 animate-leaf-float">🌱</div>
                <h2 className="text-xl font-bold text-brand-ink mb-2">
                    嗨,{name ?? '小伙伴'}
                </h2>
                <p className="text-muted">
                    还没有工资期,{role === 'boss' ? '去 Supabase 后台添加吧' : '等老板配置好就能填了'}
                </p>
            </div>
        </main>
    );
}
