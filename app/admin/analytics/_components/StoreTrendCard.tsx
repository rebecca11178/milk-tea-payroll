/**
 * 单店历月趋势卡
 * 顶部 store + 涨跌指标(最新 vs 上月)
 * 下方 各月横向柱
 */

const fmtMoney = (v: number) =>
    `¥${Math.round(v).toLocaleString('zh-CN')}`;

export type MonthlyPoint = {
    yearMonth: string;
    profit: number;
};

export function StoreTrendCard({
    storeName,
    color,
    months,
}: {
    storeName: string;
    color: string;
    months: MonthlyPoint[]; // 按时间从早到晚
}) {
    // 趋势:最新月 vs 上一月
    const last = months[months.length - 1];
    const prev = months[months.length - 2];

    let trend: 'up' | 'down' | 'flat' | 'none' = 'none';
    let deltaAbs = 0;
    let deltaPct = 0;
    if (last && prev) {
        deltaAbs = last.profit - prev.profit;
        if (prev.profit !== 0) {
            deltaPct = (deltaAbs / Math.abs(prev.profit)) * 100;
        }
        trend = deltaAbs > 0 ? 'up' : deltaAbs < 0 ? 'down' : 'flat';
    } else if (last) {
        trend = 'none';
    }

    // 柱长归一:用所有月的 |profit| 最大值
    const maxAbs = Math.max(1, ...months.map((m) => Math.abs(m.profit)));

    return (
        <div className="bg-white rounded-bubble shadow-leaf-sm p-5 border-l-4" style={{ borderLeftColor: color }}>
            {/* 头部:店名 + 趋势 */}
            <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                <div className="flex items-center gap-2">
                    <span className="text-xl">🧋</span>
                    <span className="font-semibold text-brand-ink">{storeName}</span>
                </div>
                <TrendChip trend={trend} deltaAbs={deltaAbs} deltaPct={deltaPct} />
            </div>

            {/* 月度柱列表 */}
            {months.length === 0 ? (
                <p className="text-sm text-muted text-center py-4">
                    还没有月份数据
                </p>
            ) : (
                <div className="space-y-1.5">
                    {months.map((m) => {
                        const v = m.profit;
                        const negative = v < 0;
                        const pct = Math.min(100, (Math.abs(v) / maxAbs) * 100);
                        return (
                            <div
                                key={m.yearMonth}
                                className="grid grid-cols-[60px_1fr] gap-2 items-center text-xs"
                            >
                                <div className="text-muted font-num">{m.yearMonth}</div>
                                <div className="relative h-5 bg-mist-gray rounded-full overflow-hidden">
                                    <div
                                        className="absolute left-0 top-0 h-full rounded-full transition-all flex items-center px-2"
                                        style={{
                                            width: `${Math.max(pct, 4)}%`,
                                            backgroundColor: negative ? '#FCA5A5' : color,
                                        }}
                                    >
                                        {pct > 24 && (
                                            <span className="text-[10px] text-white font-num font-bold whitespace-nowrap">
                                                {fmtMoney(v)}
                                            </span>
                                        )}
                                    </div>
                                    {pct <= 24 && (
                                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-num font-medium text-ink">
                                            {fmtMoney(v)}
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function TrendChip({
    trend,
    deltaAbs,
    deltaPct,
}: {
    trend: 'up' | 'down' | 'flat' | 'none';
    deltaAbs: number;
    deltaPct: number;
}) {
    if (trend === 'none') {
        return (
            <span className="text-xs text-muted">— 新店,无对比 —</span>
        );
    }
    if (trend === 'flat') {
        return (
            <span className="text-xs px-2.5 py-1 rounded-full bg-line text-muted font-medium">
                持平
            </span>
        );
    }
    const isUp = trend === 'up';
    const sign = isUp ? '+' : '−';
    return (
        <span
            className={`text-xs px-2.5 py-1 rounded-full font-medium font-num flex items-center gap-1 ${
                isUp
                    ? 'bg-brand-soft text-brand-ink'
                    : 'bg-strawberry/20 text-red-700'
            }`}
            title="对比上一个月"
        >
            <span className="text-base leading-none">{isUp ? '▲' : '▼'}</span>
            <span>{sign}¥{Math.abs(Math.round(deltaAbs)).toLocaleString('zh-CN')}</span>
            {deltaPct !== 0 && (
                <span className="opacity-70">
                    ({sign}{Math.abs(deltaPct).toFixed(1)}%)
                </span>
            )}
        </span>
    );
}
