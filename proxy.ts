/**
 * Next.js 16+ 用 proxy.ts 替代 middleware.ts。
 * 功能一样:每次请求都跑一遍,刷新 Supabase 的 session cookie。
 */
import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function proxy(request: NextRequest) {
    return await updateSession(request);
}

export const config = {
    matcher: [
        // 跳过静态资源和图片优化
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
};
