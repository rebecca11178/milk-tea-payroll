/**
 * 分组柱状图:X 轴月份,每月 N 根柱(每店一色)
 * 用纯 SVG,不引第三方库
 */

const fmtMoney = (v: number) =>
    `¥${Math.round(v).toLocaleString('zh-CN')}`;

export type GridPoint = {
    yearMonth: string;
    storeId: string;
    storeName: string;
    profit: number;
};

export type StoreLegend = {
    storeId: string;
    storeName: string;
    color: string;
};

export function BigChart({
    months,
    stores,
    data,
}: {
    months: string[];
    stores: StoreLegend[];
    data: GridPoint[];
}) {
    if (months.length === 0 || stores.length === 0) {
        return (
            <div className="bg-white rounded-bubble shadow-leaf p-8 text-center text-muted">
                还没有任何月份数据,去 💰 利润 & 提成 那页填几个月先
            </div>
        );
    }

    // 查找辅助
    const key = (m: string, s: string) => `${m}|${s}`;
    const byKey = new Map<string, number>();
    for (const d of data) byKey.set(key(d.yearMonth, d.storeId), d.profit);

    // 找全局最大、最小值(为了对称纵轴)
    const allValues = Array.from(byKey.values());
    const maxV = Math.max(0, ...allValues);
    const minV = Math.min(0, ...allValues);
    const range = Math.max(1, maxV - minV);

    // SVG 几何
    const W = 900;                  // viewBox 宽
    const H = 360;                  // viewBox 高
    const pad = { top: 24, right: 24, bottom: 56, left: 64 };
    const innerW = W - pad.left - pad.right;
    const innerH = H - pad.top - pad.bottom;
    const monthCount = months.length;
    const storeCount = stores.length;
    const groupW = innerW / monthCount;
    const groupGap = 14;                                 // 月之间留空
    const usableGroupW = groupW - groupGap;
    const barW = Math.max(4, usableGroupW / storeCount); // 单根柱宽

    // Y 坐标变换:value → y
    const y0 = pad.top + (maxV / range) * innerH;   // y=0 的位置
    const valueToY = (v: number) =>
        pad.top + ((maxV - v) / range) * innerH;

    return (
        <div className="bg-white rounded-bubble shadow-leaf p-5">
            <div className="flex items-baseline justify-between mb-3 flex-wrap gap-2">
                <h3 className="text-base font-semibold text-brand-ink">
                    📊 各店逐月利润对比
                </h3>
                <p className="text-xs text-muted">
                    纵轴 = 月利润 ¥ · 同月相同位置一颜色 = 同一店
                </p>
            </div>

            {/* SVG */}
            <div className="overflow-x-auto">
                <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full"
                    style={{ minWidth: monthCount * 100 }}
                >
                    {/* 网格横线 + Y 刻度 */}
                    {[0, 0.25, 0.5, 0.75, 1].map((p) => {
                        const v = minV + range * p;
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

                    {/* 零轴(粗一点)*/}
                    <line
                        x1={pad.left}
                        x2={W - pad.right}
                        y1={y0}
                        y2={y0}
                        stroke="#9CA3AF"
                        strokeWidth="1.5"
                    />

                    {/* 月份组 */}
                    {months.map((m, i) => {
                        const groupX = pad.left + i * groupW + groupGap / 2;
                        return (
                            <g key={m}>
                                {/* 月份标签 */}
                                <text
                                    x={groupX + usableGroupW / 2}
                                    y={H - pad.bottom + 22}
                                    textAnchor="middle"
                                    fontSize="11"
                                    fill="#374151"
                                    fontWeight="500"
                                >
                                    {m}
                                </text>
                                {/* 每店一根柱 */}
                                {stores.map((s, j) => {
                                    const v = byKey.get(key(m, s.storeId)) ?? 0;
                                    const negative = v < 0;
                                    const top = valueToY(Math.max(v, 0));
                                    const bottom = valueToY(Math.min(v, 0));
                                    const h = Math.max(2, bottom - top);
                                    const x = groupX + j * barW;
                                    return (
                                        <g key={s.storeId}>
                                            <rect
                                                x={x + 1}
                                                y={top}
                                                width={barW - 2}
                                                height={h}
                                                fill={s.color}
                                                opacity={negative ? 0.55 : 1}
                                                rx={2}
                                            >
                                                <title>
                                                    {m} · {s.storeName}: {fmtMoney(v)}
                                                </title>
                                            </rect>
                                        </g>
                                    );
                                })}
                            </g>
                        );
                    })}
                </svg>
            </div>

            {/* 图例 */}
            <div className="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t border-line">
                {stores.map((s) => (
                    <div key={s.storeId} className="flex items-center gap-1.5 text-xs">
                        <span
                            className="inline-block w-3 h-3 rounded-sm"
                            style={{ backgroundColor: s.color }}
                        />
                        <span className="text-ink">{s.storeName}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
