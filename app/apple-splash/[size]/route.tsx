/**
 * iOS PWA 启动屏 — 动态按尺寸生成
 *
 * 调用:/apple-splash/1170x2532  → 返回该尺寸的 PNG
 * layout 里把不同尺寸通过 apple-touch-startup-image link 引用
 */

import { ImageResponse } from 'next/og';

type Params = Promise<{ size: string }>;

export async function GET(_request: Request, ctx: { params: Params }) {
    const { size } = await ctx.params;
    const m = size.match(/^(\d+)x(\d+)$/);
    if (!m) {
        return new Response('bad size', { status: 400 });
    }
    const width = parseInt(m[1], 10);
    const height = parseInt(m[2], 10);

    // 限制范围,防止滥用
    if (width < 100 || width > 3000 || height < 100 || height > 3000) {
        return new Response('size out of range', { status: 400 });
    }

    // 字号根据宽度自适应
    const bigSize = Math.round(width * 0.13);
    const subSize = Math.round(width * 0.035);
    const labelSize = Math.round(width * 0.022);

    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    background:
                        'linear-gradient(160deg, #0A3D2C 0%, #064E3B 50%, #047857 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                }}
            >
                {/* 左上角金色小方块 - 装饰 */}
                <div
                    style={{
                        position: 'absolute',
                        top: Math.round(width * 0.06),
                        left: Math.round(width * 0.06),
                        width: Math.round(width * 0.045),
                        height: Math.round(width * 0.045),
                        background: '#DAA855',
                    }}
                />

                {/* 顶部 mono 角标 */}
                <div
                    style={{
                        position: 'absolute',
                        top: Math.round(width * 0.07),
                        right: Math.round(width * 0.06),
                        fontSize: labelSize,
                        color: '#ECFDF5',
                        opacity: 0.55,
                        letterSpacing: '0.4em',
                        textTransform: 'uppercase',
                        display: 'flex',
                    }}
                >
                    / Payroll
                </div>

                {/* 主字标 BAOFU */}
                <div
                    style={{
                        fontSize: bigSize,
                        fontWeight: 900,
                        color: '#DAA855',
                        letterSpacing: '0.15em',
                        textShadow: '0 4px 16px rgba(0,0,0,0.4)',
                        display: 'flex',
                    }}
                >
                    BAOFU
                </div>

                {/* 分割线 */}
                <div
                    style={{
                        width: Math.round(width * 0.28),
                        height: 2,
                        background: '#ECFDF5',
                        marginTop: Math.round(width * 0.04),
                        opacity: 0.4,
                    }}
                />

                {/* 副标题 */}
                <div
                    style={{
                        fontSize: subSize,
                        color: '#ECFDF5',
                        opacity: 0.75,
                        letterSpacing: '0.1em',
                        marginTop: Math.round(width * 0.025),
                        display: 'flex',
                    }}
                >
                    暴富奶茶店 · 工资管理
                </div>

                {/* 底部 mono */}
                <div
                    style={{
                        position: 'absolute',
                        bottom: Math.round(width * 0.06),
                        fontSize: labelSize,
                        color: '#ECFDF5',
                        opacity: 0.45,
                        letterSpacing: '0.3em',
                        display: 'flex',
                    }}
                >
                    / 2026 · v1.0
                </div>
            </div>
        ),
        { width, height },
    );
}
