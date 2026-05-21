/**
 * 单店聚焦视图
 * 顶部 4 张统计卡(累计 / 月均 / 最高 / 最低)+ 月度垂直柱状图
 */

const fmtMoney = (v: number) =>
    `¥${Math.round(v).toLocaleString('zh-CN')}`;

export type MonthlyPoint = { yearMonth: string; profit: number };

export function SingleStoreChart({
    storeName,
    color,
    months,
}: {
    storeName: string;
    color: string;
    months: MonthlyPoint[];
}) {
    if (months.length === 0) {
        return (
            <div className="bg-white rounded-bubble shadow-leaf p-10 text-center">
                <div className="text-5xl mb-3">🌱</div>
                <p className="text-muted">
                    🏪 {storeName} 还没有任何月份数据
                </p>
                <p className="text-xs text-muted mt-2">
                    去 💰 利润 & 提成 那页填实收/支出,然后审核工资,数据就会出现
                </p>
            </div>
        );
    }

    // 统计
    const profits = months.map((m) => m.profit);
    const total = profits.reduce((s, v) => s + v, 0);
    const avg = total / profits.length;
    const max = Math.max(...profits);
    const min = Math.min(...profits);
    const maxAbs = Math.max(Math.abs(max), Math.abs(min), 1);

    // 趋势
    const latest = months[months.length - 1];
    const prev = months.length >= 2 ? months[months.length - 2] : null;
    const delta = prev ? latest.profit - prev.profit : 0;
    const deltaPct =
        prev && prev.profit !== 0 ? (delta / Math.abs(prev.profit)) * 100 : 0;

    // SVG 几何
    const W = 900;
    const H = 360;
    const pad = { top: 24, right: 24, bottom: 60, left: 64 };
    const innerW = W - pad.left - pad.right;
    const innerH = H - pad.top - pad.bottom;
    const slotW = innerW / months.length;
    const barGap = Math.min(20, slotW * 0.2);
    const barW = slotW - barGap;

    const valueRange = Math.max(1, max - min);
    const y0 = pad.top + (max / valueRange) * innerH;
    const valueToY = (v: number) =>
        pad.top + ((max - v) / valueRange) * innerH;

    return (
        <div className="space-y-6">
            {/* 4 张统计卡 */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard
                    label="累计利润"
                    value={fmtMoney(total)}
                    note={`${months.length} 个月`}
                    color={total >= 0 ? color : '#FCA5A5'}
                />
                <StatCard
                    label="月均利润"
                    value={fmtMoney(avg)}
                    color={avg >= 0 ? color : '#FCA5A5'}
                />
                <StatCard
                    label="最高单月"
                    value={fmtMoney(max)}
                    note={
                        months.find((m) => m.profit === max)?.yearMonth
                    }
                    color={color}
                />
                <StatCard
                    label="最低单月"
                    value={fmtMoney(min)}
                    note={
                        months.find((m) => m.profit === min)?.yearMonth
                    }
                    color={min < 0 ? '#FCA5A5' : color}
                />
            </div>

            {/* 大柱状图 */}
            <div className="bg-white rounded-bubble shadow-leaf p-5">
                <div className="flex items-baseline justify-between mb-4 flex-wrap gap-2">
                    <div>
                        <h3 className="text-base font-semibold text-brand-ink">
                            🏪 {storeName} · 历月利润
                        </h3>
                        <p className="text-xs text-muted mt-0.5">
                            鼠标停在柱子上看具体金额
                        </p>
                    </div>
                    {prev && (
                        <TrendBadge delta={delta} deltaPct={deltaPct} />
                    )}
                </div>

                <div className="overflow-x-auto">
                    <svg
                        viewBox={`0 0 ${W} ${H}`}
                        className="w-full"
                        style={{ minWidth: months.length * 80 }}
                    >
                        {/* 横向网格线 + Y 刻度 */}
                        {[0, 0.25, 0.5, 0.75, 1].map((p) => {
                            const v = min + valueRange * p;
                            const y = valueToY(v);
                            return (
                                <g key={p}>
                                    <line
                                        x1={pad.left}
                                        x2={W - pad.right}
                                        y1={y}
                                        y2={y}
                                        stroke="#E5E7EB"
                                        strokeDasharray="3 3"
                                    />
                                    <text
                                        x={pad.left - 8}
                                        y={y}
                                        textAnchor="end"
                                        dominantBaseline="middle"
                                        fontSize="11"
                                        fill="#6B7280"
                                    >
                                        {fmtMoney(v)}
                                    </text>
                                </g>
                            );
                        })}

                        {/* 零轴 */}
                        <line
                            x1={pad.left}
                            x2={W - pad.right}
                            y1={y0}
                            y2={y0}
                            stroke="#9CA3AF"
                            strokeWidth="1.5"
                        />

                        {/* 月度柱 */}
                        {months.map((m, i) => {
                            const v = m.profit;
                            const negative = v < 0;
                            const top = valueToY(Math.max(v, 0));
                            const bottom = valueToY(Math.min(v, 0));
                            const h = Math.max(2, bottom - top);
                            const x = pad.left + i * slotW + barGap / 2;
                            const cx = x + barW / 2;
                            // 文字位置:正值在柱顶上方,负值在柱底下方
                            const labelY = negative ? bottom + 14 : top - 6;
                            return (
                                <g key={m.yearMonth}>
                                    <rect
                                        x={x}
                                        y={top}
                                        width={barW}
                                        height={h}
                                        fill={negative ? '#FCA5A5' : color}
                                        rx={4}
                                        opacity={i === months.length - 1 ? 1 : 0.85}
                                    >
                                        <title>
                                            {m.yearMonth}: {fmtMoney(v)}
                                        </title>
                                    </rect>
                                    {/* 柱顶/底 数字标签 */}
                                    <text
                                        x={cx}
                                        y={labelY}
                                        textAnchor="middle"
                                        fontSize="11"
                                        fontWeight="600"
                                        fill={negative ? '#DC2626' : '#064E3B'}
                                    >
                                        {fmtMoney(v)}
                                    </text>
                                    {/* X 轴月份标签 */}
                                    <text
                                        x={cx}
                                        y={H - pad.bottom + 22}
                                        textAnchor="middle"
                                        fontSize="11"
                                        fill="#374151"
                                        fontWeight={i === months.length - 1 ? 700 : 500}
                                    >
                                        {m.yearMonth}
                                    </text>
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>
        </div>
    );
}

function StatCard({
    label,
    value,
    note,
    color,
}: {
    label: string;
    value: string;
    note?: string;
    color: string;
}) {
    return (
        <div
            className="bg-white rounded-bubble shadow-leaf-sm p-4 border-l-4"
            style={{ borderLeftColor: color }}
        >
            <div className="text-xs text-muted">{label}</div>
            <div className="text-xl font-num font-bold text-brand-ink mt-1">
                {value}
            </div>
            {note && (
                <div className="text-[11px] text-muted mt-0.5 font-num">
                    {note}
                </div>
            )}
        </div>
    );
}

function TrendBadge({
    delta,
    deltaPct,
}: {
    delta: number;
    deltaPct: number;
}) {
    if (delta === 0) {
        return (
            <span className="text-xs px-3 py-1.5 rounded-full bg-line text-muted font-medium">
                持平
            </span>
        );
    }
    const up = delta > 0;
    const sign = up ? '+' : '−';
    return (
        <span
            className={`text-sm px-3 py-1.5 rounded-full font-medium font-num flex items-center gap-1.5 ${
                up
                    ? 'bg-brand-soft text-brand-ink'
                    : 'bg-strawberry/20 text-red-700'
            }`}
            title="对比上一个月"
        >
            <span className="text-base leading-none">{up ? '▲' : '▼'}</span>
            <span className="font-bold">
                {sign}¥{Math.abs(Math.round(delta)).toLocaleString('zh-CN')}
            </span>
            {deltaPct !== 0 && (
                <span className="opacity-70 text-xs">
                    ({sign}{Math.abs(deltaPct).toFixed(1)}%)
                </span>
            )}
        </span>
    );
}
