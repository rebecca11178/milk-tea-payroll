/**
 * 把当前用户 + profile 查询缓存到一次请求内
 *
 * 用 React 的 cache():在一次 server render 内多个组件调用同一函数 → 实际只查一次
 * 这样 layout 拉了 profile,page 再调 getCachedUser() 就是 instant 命中
 *
 * 实测对中国用户访问 Vercel sin1 区:每次省 ~200ms 网络往返
 */
import { cache } from 'react';
import { createClient } from './supabase/server';

export type UserContext = {
    userId: string | null;
    name: string | null;
    role: 'boss' | 'manager' | null;
    storeId: string | null;
};

export const getCachedUserContext = cache(async (): Promise<UserContext> => {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
        return { userId: null, name: null, role: null, storeId: null };
    }
    const { data: profile } = await supabase
        .from('users')
        .select('name, role, store_id')
        .eq('id', user.id)
        .single();
    return {
        userId: user.id,
        name: profile?.name ?? null,
        role: (profile?.role as 'boss' | 'manager') ?? null,
        storeId: (profile?.store_id as string | null) ?? null,
    };
});
