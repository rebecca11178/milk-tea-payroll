'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/audit';
import { randomTempPassword, doBulkRotate, type BulkRotateResult, type ResetPasswordResult } from '@/lib/rotate-passwords';

const ADMIN_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`;
const REST_USERS = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/users`;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const adminHeaders = () => ({
    'Content-Type': 'application/json',
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
});

export async function createManager(formData: FormData) {
    const email = String(formData.get('email') ?? '').trim();
    const name = String(formData.get('name') ?? '').trim();
    const store_id = String(formData.get('store_id') ?? '');

    if (!email || !name || !store_id) {
        redirect('/admin/managers?err=' + encodeURIComponent('字段不能为空'));
    }

    // 仅 boss 可操作
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const { data: me } = await supabase
        .from('users')
        .select('name, role')
        .eq('id', user.id)
        .single();
    if (me?.role !== 'boss') {
        redirect('/admin/managers?err=' + encodeURIComponent('只有老板可以新建账号'));
    }
    const userName = me?.name ?? '老板';

    // 1. 调 Admin API 建 auth user
    const tempPwd = randomTempPassword();
    const authRes = await fetch(ADMIN_URL, {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
            email,
            password: tempPwd,
            email_confirm: true,
        }),
    });
    const authBody = await authRes.json();
    if (!authRes.ok || !authBody.id) {
        const msg =
            authBody.msg ??
            authBody.error_description ??
            authBody.error ??
            '建账号失败';
        redirect('/admin/managers?err=' + encodeURIComponent(msg));
    }
    const newId = authBody.id as string;

    // 2. 用 service_role 插 public.users(绕 RLS)
    //    顺手把临时密码写入 current_password,这样老板能在管理页"显示密码"看到
    const insRes = await fetch(REST_USERS, {
        method: 'POST',
        headers: { ...adminHeaders(), Prefer: 'return=minimal' },
        body: JSON.stringify({
            id: newId,
            name,
            role: 'manager',
            store_id,
            must_change_password: true,
            current_password: tempPwd,
        }),
    });
    if (!insRes.ok) {
        const errMsg = await insRes.text();
        // 回滚刚才的 auth user,避免孤立账号
        await fetch(`${ADMIN_URL}/${newId}`, {
            method: 'DELETE',
            headers: adminHeaders(),
        });
        redirect(
            '/admin/managers?err=' + encodeURIComponent('档案写入失败:' + errMsg),
        );
    }

    // 查门店名,补到 audit log 上下文里
    const { data: store } = await supabase
        .from('stores').select('name').eq('id', store_id).single();
    await writeAuditLog(supabase, {
        actorId: user.id,
        actorName: userName,
        action: 'create_manager',
        targetTable: 'users',
        targetId: newId,
        afterData: { email, name, store_id, store_name: store?.name },
    });

    revalidatePath('/admin/managers');
    redirect('/admin/managers?created=' + encodeURIComponent(email));
}

// ============================================================
// 单个店长重置密码
//   - 留空 → 系统生成随机密码并显示一次
//   - 填值 → 用老板自己设的密码
// ============================================================
export async function resetOneManagerPasswordAction(
    formData: FormData,
): Promise<ResetPasswordResult> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: '未登录' };

    const { data: me } = await supabase
        .from('users').select('name, role').eq('id', user.id).single();
    if (me?.role !== 'boss') return { ok: false, error: '只有老板可以重置密码' };
    const bossName = me?.name ?? '老板';

    const managerId = String(formData.get('manager_id') ?? '');
    if (!managerId) return { ok: false, error: '缺少 manager_id' };

    const customPwd = String(formData.get('new_password') ?? '').trim();
    const newPassword = customPwd || randomTempPassword();

    if (newPassword.length < 6) {
        return { ok: false, error: '密码至少 6 位' };
    }

    // 拉目标店长资料(写 audit 用)
    const { data: target } = await supabase
        .from('users')
        .select('name, store_id, stores(name)')
        .eq('id', managerId)
        .eq('role', 'manager')
        .single();
    if (!target) return { ok: false, error: '店长不存在' };

    // 调 Supabase Admin API 改密码
    const res = await fetch(`${ADMIN_URL}/${managerId}`, {
        method: 'PUT',
        headers: adminHeaders(),
        body: JSON.stringify({ password: newPassword }),
    });

    if (!res.ok) {
        const body = await res.text();
        return { ok: false, error: '改密码失败:' + body };
    }

    // 同步把明文密码写回 public.users.current_password,方便老板回看
    await fetch(`${REST_USERS}?id=eq.${managerId}`, {
        method: 'PATCH',
        headers: { ...adminHeaders(), Prefer: 'return=minimal' },
        body: JSON.stringify({ current_password: newPassword }),
    });

    // 拉邮箱(从 auth.users 通过 admin API 反查太重,直接走我们自己 DB 也没存 email)
    // 用 admin GET
    const userRes = await fetch(`${ADMIN_URL}/${managerId}`, {
        method: 'GET',
        headers: adminHeaders(),
    });
    const userBody = userRes.ok ? await userRes.json() : null;
    const email = userBody?.email ?? '—';

    const storeName =
        (target.stores as unknown as { name: string } | null)?.name ?? '—';

    // audit log(不存密码本身)
    await writeAuditLog(supabase, {
        actorId: user.id,
        actorName: bossName,
        action: 'reset_password',
        targetTable: 'users',
        targetId: managerId,
        afterData: {
            target_name: target.name,
            target_email: email,
            store_name: storeName,
            mode: customPwd ? 'manual' : 'random',
        },
    });

    revalidatePath('/admin/managers');
    return {
        ok: true,
        name: target.name,
        email,
        newPassword,
    };
}

// ============================================================
// 批量轮换全部 active 店长密码(老板手动入口)
// cron 入口在 /api/auth/rotate-passwords/route.ts
// 核心逻辑在 lib/rotate-passwords.ts
// ============================================================
export async function bulkRotateManagerPasswordsAction(): Promise<BulkRotateResult> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: '未登录' };

    const { data: me } = await supabase
        .from('users').select('name, role').eq('id', user.id).single();
    if (me?.role !== 'boss') return { ok: false, error: '只有老板能批量轮换' };
    const bossName = me?.name ?? '老板';

    const result = await doBulkRotate(supabase, user.id, bossName);
    revalidatePath('/admin/managers');
    return result;
}
