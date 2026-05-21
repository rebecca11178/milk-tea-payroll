import type { NextConfig } from 'next';

/**
 * 安全 headers — 全站默认加上
 *
 * 防御目标:
 *   - 点击劫持(X-Frame-Options / CSP frame-ancestors)
 *   - XSS / MIME-sniff(X-Content-Type-Options)
 *   - 强制 HTTPS(HSTS,Vercel 默认开但加上明示)
 *   - 跨站 referer 泄漏(Referrer-Policy)
 *   - 摄像头/麦克风等高危 API 误用(Permissions-Policy)
 */
const securityHeaders = [
    // 强制 HTTPS,1 年内浏览器拒绝降级 http(子域名也覆盖)
    {
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
    },
    // 不允许任意域名 iframe 套这个站(点击劫持防护)
    {
        key: 'X-Frame-Options',
        value: 'DENY',
    },
    // 浏览器严格按 Content-Type 解析,不要"猜测"
    {
        key: 'X-Content-Type-Options',
        value: 'nosniff',
    },
    // 跨站跳转时只发同源 referrer
    {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin',
    },
    // 禁用一系列高危浏览器 API
    {
        key: 'Permissions-Policy',
        value: [
            'camera=()',
            'microphone=()',
            'geolocation=()',
            'usb=()',
            'magnetometer=()',
            'accelerometer=()',
            'gyroscope=()',
            'payment=()',
        ].join(', '),
    },
];

const nextConfig: NextConfig = {
    async headers() {
        return [
            {
                source: '/:path*',
                headers: securityHeaders,
            },
        ];
    },
    // 生产构建启用源码压缩
    compress: true,
    productionBrowserSourceMaps: false,
};

export default nextConfig;
