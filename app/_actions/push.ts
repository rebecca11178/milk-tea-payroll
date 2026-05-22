'use server';

/**
 * 订阅 / 退订推送通知 — 客户端调用
 */

import { createClient } from '@/lib/supabase/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

type Subscription = {
    endpoint: string;
    keys: { p256dh: string; auth: string };
};

/** 把当前设备的推送订阅写入 users.push_subscriptions */
export async function saveSubscriptionAction(
    sub: Subscription,
): Promise<{ ok?: true; error?: string }> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: '未登录' };

    // 拉当前 push_subscriptions
    const r1 = await fetch(
        `${SUPABASE_URL}/rest/v1/users?id=eq.${user.id}&select=push_subscriptions`,
        {
            headers: {
                apikey: SERVICE_KEY,
                Authorization: `Bearer ${SERVICE_KEY}`,
            },
        },
    );
    if (!r1.ok) return { error: '查询失败' };
    const rows = (await r1.json()) as Array<{
        push_subscriptions: Subscription[] | null;
    }>;
    const current = Array.isArray(rows[0]?.push_subscriptions)
        ? rows[0].push_subscriptions
        : [];

    // 去重 + 追加
    const filtered = current.filter((s) => s.endpoint !== sub.endpoint);
    const updated = [...filtered, sub];

    const r2 = await fetch(
        `${SUPABASE_URL}/rest/v1/users?id=eq.${user.id}`,
        {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                apikey: SERVICE_KEY,
                Authorization: `Bearer ${SERVICE_KEY}`,
                Prefer: 'return=minimal',
            },
            body: JSON.stringify({ push_subscriptions: updated }),
        },
    );
    if (!r2.ok) return { error: '写入失败' };

    return { ok: true };
}

/** 退订当前设备的推送 */
export async function removeSubscriptionAction(
    endpoint: string,
): Promise<{ ok?: true; error?: string }> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: '未登录' };

    const r1 = await fetch(
        `${SUPABASE_URL}/rest/v1/users?id=eq.${user.id}&select=push_subscriptions`,
        {
            headers: {
                apikey: SERVICE_KEY,
                Authorization: `Bearer ${SERVICE_KEY}`,
            },
        },
    );
    if (!r1.ok) return { error: '查询失败' };
    const rows = (await r1.json()) as Array<{
        push_subscriptions: Subscription[] | null;
    }>;
    const current = Array.isArray(rows[0]?.push_subscriptions)
        ? rows[0].push_subscriptions
        : [];
    const updated = current.filter((s) => s.endpoint !== endpoint);

    await fetch(`${SUPABASE_URL}/rest/v1/users?id=eq.${user.id}`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            apikey: SERVICE_KEY,
            Authorization: `Bearer ${SERVICE_KEY}`,
            Prefer: 'return=minimal',
        },
        body: JSON.stringify({ push_subscriptions: updated }),
    });

    return { ok: true };
}
