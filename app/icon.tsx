import { ImageResponse } from 'next/og';

/**
 * 通用应用图标 — 用于 PWA / favicon / 安卓桌面
 * 192x192 圆角(Android Material 自动适配)
 *
 * 设计:深森林绿底 + 大字"BAOFU" + 香槟金 accent line
 */

export const size = { width: 192, height: 192 };
export const contentType = 'image/png';

export default function Icon() {
    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    background:
                        'linear-gradient(135deg, #0A3D2C 0%, #064E3B 60%, #047857 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 38, // 20% rounded
                    position: 'relative',
                }}
            >
                {/* 左上角小金色装饰方块 */}
                <div
                    style={{
                        position: 'absolute',
                        top: 18,
                        left: 18,
                        width: 14,
                        height: 14,
                        background: '#DAA855',
                        border: '2px solid #DAA855',
                    }}
                />

                {/* BAOFU 主字标 */}
                <div
                    style={{
                        fontSize: 50,
                        fontWeight: 900,
                        color: '#DAA855',
                        letterSpacing: '0.12em',
                        textShadow: '0 2px 6px rgba(0,0,0,0.3)',
                        display: 'flex',
                    }}
                >
                    BAOFU
                </div>

                {/* 分割线 */}
                <div
                    style={{
                        width: 80,
                        height: 2,
                        background: '#ECFDF5',
                        marginTop: 14,
                        opacity: 0.5,
                    }}
                />

                {/* 下方 mono 角标 */}
                <div
                    style={{
                        fontSize: 14,
                        color: '#ECFDF5',
                        opacity: 0.7,
                        letterSpacing: '0.3em',
                        marginTop: 10,
                        display: 'flex',
                    }}
                >
                    PAYROLL
                </div>
            </div>
        ),
        { width: 192, height: 192 },
    );
}
