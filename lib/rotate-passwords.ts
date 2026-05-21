/**
 * 月度密码轮换 — 核心逻辑
 * 不能放在 'use server' 文件里(因为它接受 supabase 实例参数,
 * 而 Server Action 的参数必须是可序列化的)
 *
 * 被以下地方共用:
 *   - app/admin/managers/actions.ts (Server Action 入口,老板手动触发)
 *   - app/api/auth/rotate-passwords/route.ts (cron 触发)
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { writeAuditLog } from '@/lib/audit';

const ADMIN_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`;
const REST_USERS = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/users`;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminHeaders = () => ({
    'Content-Type': 'application/json',
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
});

export function randomTempPassword(len = 14): string {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let p = '';
    for (let i = 0; i < len; i++) p += chars[Math.floor(Math.random() * chars.length)];
    return p;
}

export type BulkRotateResult = {
    ok: boolean;
    error?: string;
    results?: Array<{
        manager_id: string;
        name: string;
        email: string;
        store_name: string;
        new_password: string;
    }>;
};

export type ResetPasswordResult = {
    ok: boolean;
    error?: string;
    name?: string;
    email?: string;
    newPassword?: string;
};

export async function doBulkRotate(
    supabase: SupabaseClient,
    actorId: string,
    actorName: string,
): Promise<BulkRotateResult> {
    const { data: managers } = await supabase
        .from('users')
        .select('id, name, store_id, stores(name)')
        .eq('role', 'manager')
        .eq('is_active', true);

    if (!managers || managers.length === 0) {
        return { ok: false, error: '没有 active 店长' };
    }

    const results: NonNullable<BulkRotateResult['results']> = [];

    for (const m of managers) {
        const newPwd = randomTempPassword();

        const updateRes = await fetch(`${ADMIN_URL}/${m.id}`, {
            method: 'PUT',
            headers: adminHeaders(),
            body: JSON.stringify({ password: newPwd }),
        });

        if (!updateRes.ok) {
            console.error(`[bulkRotate] failed for ${m.id}:`, await updateRes.text());
            continue;
        }

        // 把明文密码同步写到 public.users.current_password,便于老板回看
        await fetch(`${REST_USERS}?id=eq.${m.id}`, {
            method: 'PATCH',
            headers: { ...adminHeaders(), Prefer: 'return=minimal' },
            body: JSON.stringify({ current_password: newPwd }),
        });

        const getRes = await fetch(`${ADMIN_URL}/${m.id}`, {
            method: 'GET',
            headers: adminHeaders(),
        });
        const userBody = getRes.ok ? await getRes.json() : null;
        const email = userBody?.email ?? '—';
        const storeName =
            (m.stores as unknown as { name: string } | null)?.name ?? '—';

        results.push({
            manager_id: m.id,
            name: m.name,
            email,
            store_name: storeName,
            new_password: newPwd,
        });
    }

    await writeAuditLog(supabase, {
        actorId,
        actorName,
        action: 'bulk_rotate_password',
        targetTable: 'users',
        afterData: {
            actor: actorName,
            count: results.length,
            store_names: results.map((r) => r.store_name),
        },
    });

    return { ok: true, results };
}
