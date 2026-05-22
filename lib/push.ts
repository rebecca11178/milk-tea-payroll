/**
 * Web Push 推送 — 服务端封装
 *
 * 用法:
 *   import { sendPushToUser } from '@/lib/push';
 *   await sendPushToUser(userId, { title, body, url });
 */

import webpush from 'web-push';

// 一次性初始化(模块级)
const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY ?? '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT ?? 'mailto:admin@baofu.local';

let initialized = false;
function ensureInit() {
    if (initialized) return;
    if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
        throw new Error('VAPID keys 未配置 — 请检查 env');
    }
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
    initialized = true;
}

export type PushPayload = {
    title: string;
    body: string;
    url?: string; // 点通知后打开的 URL,默认 '/'
    tag?: string; // 同 tag 后续通知会替换前一个,防止刷屏
};

export type StoredSubscription = {
    endpoint: string;
    keys: { p256dh: string; auth: string };
};

/**
 * 给单个用户的所有设备订阅推送
 * 返回:[成功数, 失败数](失败一般是订阅过期了,会被自动清掉)
 */
export async function sendPushToSubscriptions(
    subs: StoredSubscription[],
    payload: PushPayload,
): Promise<{ ok: number; expired: StoredSubscription[] }> {
    ensureInit();
    const expired: StoredSubscription[] = [];
    let ok = 0;
    const body = JSON.stringify(payload);

    await Promise.all(
        subs.map(async (sub) => {
            try {
                await webpush.sendNotification(sub, body, { TTL: 60 * 60 });
                ok++;
            } catch (e) {
                const status = (e as { statusCode?: number }).statusCode;
                if (status === 404 || status === 410) {
                    // 订阅已失效 — 标记为可清理
                    expired.push(sub);
                }
                // 其他错误静默(网络抖动等)
            }
        }),
    );

    return { ok, expired };
}

/**
 * 给 user_id 列表广播推送
 * - 自动从 DB 取每个用户的 push_subscriptions
 * - 推送失效的订阅会自动从 DB 清掉
 */
export async function sendPushToUsers(
    userIds: string[],
    payload: PushPayload,
): Promise<void> {
    if (userIds.length === 0) return;

    const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    // 拉所有用户的 push_subscriptions
    const idList = userIds.map((id) => `"${id}"`).join(',');
    const res = await fetch(
        `${SUPABASE_URL}/rest/v1/users?id=in.(${idList})&select=id,push_subscriptions`,
        {
            headers: {
                apikey: SERVICE_KEY,
                Authorization: `Bearer ${SERVICE_KEY}`,
            },
        },
    );
    if (!res.ok) return;
    const users = (await res.json()) as Array<{
        id: string;
        push_subscriptions: StoredSubscription[] | null;
    }>;

    // 对每个用户推送 + 清理失效订阅
    await Promise.all(
        users.map(async (u) => {
            const subs = Array.isArray(u.push_subscriptions)
                ? u.push_subscriptions
                : [];
            if (subs.length === 0) return;

            const { expired } = await sendPushToSubscriptions(subs, payload);

            if (expired.length > 0) {
                // 从 DB 移除失效订阅
                const remaining = subs.filter(
                    (s) =>
                        !expired.some((e) => e.endpoint === s.endpoint),
                );
                await fetch(
                    `${SUPABASE_URL}/rest/v1/users?id=eq.${u.id}`,
                    {
                        method: 'PATCH',
                        headers: {
                            'Content-Type': 'application/json',
                            apikey: SERVICE_KEY,
                            Authorization: `Bearer ${SERVICE_KEY}`,
                            Prefer: 'return=minimal',
                        },
                        body: JSON.stringify({
                            push_subscriptions: remaining,
                        }),
                    },
                );
            }
        }),
    );
}
