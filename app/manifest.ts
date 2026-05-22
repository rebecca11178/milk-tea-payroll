import type { MetadataRoute } from 'next';

/**
 * PWA Web App Manifest
 *
 * iOS Safari "添加到主屏幕" + Android Chrome "安装应用"都会读这个
 * Next.js 自动暴露为 /manifest.webmanifest
 */
export default function manifest(): MetadataRoute.Manifest {
    return {
        name: '暴富奶茶店 · 工资管理',
        short_name: '暴富',
        description: '奶茶店多店工资管理系统',
        start_url: '/',
        scope: '/',
        display: 'standalone', // 全屏,无浏览器 UI
        background_color: '#FAFAF7', // 启动屏底色(浅色模式)
        theme_color: '#0A3D2C', // 状态栏 / 任务栏颜色(深森林绿)
        orientation: 'portrait',
        categories: ['business', 'productivity', 'finance'],
        lang: 'zh-CN',
        icons: [
            {
                src: '/icon',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icon',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
            {
                src: '/apple-icon',
                sizes: '180x180',
                type: 'image/png',
            },
        ],
    };
}
