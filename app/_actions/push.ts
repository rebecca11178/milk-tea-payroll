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

/**
 * 给自己发一条测试推送 — 用于诊断
 * 返回每一步的结果方便排查
 */
export async function sendTestPushAction(): Promise<{
    ok?: true;
    error?: string;
    debug?: string[];
}> {
    const debug: string[] = [];

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: '未登录', debug };
    debug.push(`✓ user: ${user.id}`);

    // 拉 subscriptions
    const r1 = await fetch(
        `${SUPABASE_URL}/rest/v1/users?id=eq.${user.id}&select=name,push_subscriptions`,
        {
            headers: {
                apikey: SERVICE_KEY,
                Authorization: `Bearer ${SERVICE_KEY}`,
            },
        },
    );
    if (!r1.ok) return { error: '查询失败', debug };
    const rows = (await r1.json()) as Array<{
        name: string;
        push_subscriptions: Subscription[] | null;
    }>;
    const subs = Array.isArray(rows[0]?.push_subscriptions)
        ? rows[0].push_subscriptions
        : [];
    debug.push(`✓ name: ${rows[0]?.name}`);
    debug.push(`✓ subs count: ${subs.length}`);
    if (subs.length > 0) {
        debug.push(`✓ endpoint: ${subs[0].endpoint.slice(0, 60)}...`);
    }

    if (subs.length === 0) {
        return {
            error: '没有订阅,先点开启推送通知',
            debug,
        };
    }

    // 检查 VAPID 是否配置
    const hasPub = !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const hasPriv = !!process.env.VAPID_PRIVATE_KEY;
    debug.push(`✓ VAPID_PUBLIC: ${hasPub ? 'set' : '❌ MISSING'}`);
    debug.push(`✓ VAPID_PRIVATE: ${hasPriv ? 'set' : '❌ MISSING'}`);
    if (!hasPub || !hasPriv) {
        return { error: 'VAPID 环境变量未配置', debug };
    }

    // 发送
    try {
        const { sendPushToSubscriptions } = await import('@/lib/push');
        const result = await sendPushToSubscriptions(subs, {
            title: '🎉 测试推送',
            body: '如果你看到这条,说明推送系统正常工作',
            tag: 'test-' + Date.now(),
        });
        debug.push(`✓ ok: ${result.ok}`);
        debug.push(`✓ expired: ${result.expired.length}`);
        if (result.ok === 0) {
            return {
                error: '推送发送了但 0 成功 — 订阅可能失效,请重新订阅',
                debug,
            };
        }
        return { ok: true, debug };
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        debug.push(`❌ ERROR: ${msg}`);
        return { error: msg, debug };
    }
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
