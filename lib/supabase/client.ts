/**
 * 浏览器端 Supabase 客户端
 * 用在 'use client' 组件、useEffect、按钮点击等场景
 */
import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
    return createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
}
