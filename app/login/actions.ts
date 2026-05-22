'use server';

/**
 * 登录会话管理
 *
 * 单设备登录策略:
 *   - 每次成功登录 → 生成新 session_id,写入 users.current_session_id + 设置 cookie
 *   - 旧设备 cookie 里的 session_id 与 DB 不一致 → 强制登出 + 提示"已在其他设备登录"
 *
 * 1h 空闲超时:
 *   - 在客户端 IdleLogout 组件里统计
 *   - 超时 → 调用 signOutAction
 */

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const DEVICE_COOKIE = 'baofu_device';
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 天

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * 登录成功后调用:把这台设备注册成"唯一活跃设备"
 * - 生成新 UUID session_id
 * - UPDATE users.current_session_id(用 service_role 绕 RLS)
 * - 在客户端 cookie 写入这个 id
 *
 * 之前其他设备的 cookie 还是旧 session_id,下次访问就会被踢出
 */
export async function claimDeviceAction(): Promise<{ ok?: true; error?: string }> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: '未登录' };

    // 生成新 session id(浏览器可能没有 crypto.randomUUID,服务端用 Node 的)
    const sessionId = crypto.randomUUID();

    // 用 service_role 直接 UPDATE(因为 RLS 可能限制 user 只能改自己,但更新这字段也得允许 — 安全起见走 service)
    const res = await fetch(
        `${SUPABASE_URL}/rest/v1/users?id=eq.${user.id}`,
        {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                apikey: SERVICE_KEY,
                Authorization: `Bearer ${SERVICE_KEY}`,
                Prefer: 'return=minimal',
            },
            body: JSON.stringify({ current_session_id: sessionId }),
        },
    );

    if (!res.ok) {
        return { error: '注册设备失败:' + (await res.text()) };
    }

    // 写客户端 cookie
    const ck = await cookies();
    ck.set(DEVICE_COOKIE, sessionId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: DEVICE_COOKIE_MAX_AGE,
        path: '/',
    });

    return { ok: true };
}

/**
 * 主动登出 — 清掉 Supabase 会话 + 清掉设备 cookie
 * reason: 'idle' / 'manual' / 'device_taken' 用于跳转参数
 */
export async function signOutAction(reason: 'idle' | 'manual' | 'device_taken' = 'manual') {
    const supabase = await createClient();
    await supabase.auth.signOut();

    const ck = await cookies();
    ck.delete(DEVICE_COOKIE);

    redirect(`/login?err=${reason}`);
}
