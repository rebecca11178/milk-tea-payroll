import { ImageResponse } from 'next/og';

/**
 * iOS "添加到主屏幕"图标 — 180x180
 * 无圆角(iOS 会自动加 squircle)
 */

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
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
                    position: 'relative',
                }}
            >
                {/* 左上角小金色装饰方块 */}
                <div
                    style={{
                        position: 'absolute',
                        top: 16,
                        left: 16,
                        width: 13,
                        height: 13,
                        background: '#DAA855',
                    }}
                />

                {/* BAOFU 主字标 */}
                <div
                    style={{
                        fontSize: 46,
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
                        width: 74,
                        height: 2,
                        background: '#ECFDF5',
                        marginTop: 13,
                        opacity: 0.5,
                    }}
                />

                {/* 下方 mono 角标 */}
                <div
                    style={{
                        fontSize: 13,
                        color: '#ECFDF5',
                        opacity: 0.7,
                        letterSpacing: '0.3em',
                        marginTop: 9,
                        display: 'flex',
                    }}
                >
                    PAYROLL
                </div>
            </div>
        ),
        { width: 180, height: 180 },
    );
}
