/**
 * 服务端 Supabase 客户端
 * 用在 Server Component、Server Action、Route Handler、Middleware
 * 自动读写 cookie,登录态可以跨刷新保持
 */
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createClient() {
    const cookieStore = await cookies();

    return createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            cookieStore.set(name, value, options),
                        );
                    } catch {
                        // Server Component 调用时不允许 set,忽略即可,middleware 会处理
                    }
                },
            },
        },
    );
}
