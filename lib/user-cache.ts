/**
 * 把当前用户 + profile 查询缓存到一次请求内
 *
 * 用 React 的 cache():在一次 server render 内多个组件调用同一函数 → 实际只查一次
 * 这样 layout 拉了 profile,page 再调 getCachedUser() 就是 instant 命中
 *
 * 同时:做单设备会话校验 — 客户端 cookie 里的 session_id
 *   必须等于 users.current_session_id,否则 deviceMismatch=true
 *   layout 检测到 deviceMismatch 会强制登出并跳 /login?err=device_taken
 */
import { cache } from 'react';
import { cookies } from 'next/headers';
import { createClient } from './supabase/server';

export type UserContext = {
    userId: string | null;
    name: string | null;
    role: 'boss' | 'manager' | null;
    storeId: string | null;
    /**
     * 仅当已登录 + 设备 cookie 与 DB session_id 不匹配时为 true
     * Layout 会基于此强制登出
     */
    deviceMismatch: boolean;
};

const DEVICE_COOKIE = 'baofu_device';

export const getCachedUserContext = cache(async (): Promise<UserContext> => {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
        return {
            userId: null,
            name: null,
            role: null,
            storeId: null,
            deviceMismatch: false,
        };
    }

    const { data: profile } = await supabase
        .from('users')
        .select('name, role, store_id, current_session_id')
        .eq('id', user.id)
        .single();

    // 设备校验:客户端 cookie 必须和 DB 一致
    const ck = await cookies();
    const cookieDevice = ck.get(DEVICE_COOKIE)?.value ?? null;
    const dbDevice = (profile as { current_session_id?: string | null } | null)
        ?.current_session_id ?? null;

    // 只有 DB 有 session_id(说明这账号至少在一台设备登录过)且和 cookie 不一致时,才算"被挤"
    // 如果 DB 也没有 session_id(老用户、首次登录),不强制
    const deviceMismatch =
        !!dbDevice && (!cookieDevice || cookieDevice !== dbDevice);

    return {
        userId: user.id,
        name: profile?.name ?? null,
        role: (profile?.role as 'boss' | 'manager') ?? null,
        storeId: (profile?.store_id as string | null) ?? null,
        deviceMismatch,
    };
});
