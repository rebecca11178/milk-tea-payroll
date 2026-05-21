'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/audit';
import { computeDiff } from '@/lib/notes';

async function requireBoss() {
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
    if (me?.role !== 'boss') redirect('/');
    return { supabase, userId: user.id, userName: me?.name ?? '老板' };
}

function readStoreInputs(fd: FormData) {
    const name = String(fd.get('name') ?? '').trim();
    const full_name = String(fd.get('full_name') ?? '').trim() || null;
    const overtime_rate = Number(fd.get('overtime_rate') ?? 17);
    const full_attendance_bonus = Number(fd.get('full_attendance_bonus') ?? 300);
    const sort_order = Number(fd.get('sort_order') ?? 0);
    const is_active = String(fd.get('is_active') ?? 'true') === 'true';
    return {
        name,
        full_name,
        overtime_rate,
        full_attendance_bonus,
        sort_order,
        is_active,
    };
}

function validate(d: ReturnType<typeof readStoreInputs>): string | null {
    if (!d.name) return '门店简称不能为空';
    if (d.name.length > 20) return '简称太长(20 字以内)';
    if (Number.isNaN(d.overtime_rate) || d.overtime_rate < 0)
        return '加班单价不合理';
    if (Number.isNaN(d.full_attendance_bonus) || d.full_attendance_bonus < 0)
        return '全勤奖不合理';
    return null;
}

// ============================================================
// 新建门店
// ============================================================
export async function createStoreAction(formData: FormData) {
    const { supabase, userId, userName } = await requireBoss();
    const data = readStoreInputs(formData);
    const err = validate(data);
    if (err) {
        redirect('/admin/stores?err=' + encodeURIComponent(err));
    }

    // 名字唯一性(schema 已有 unique 约束,但提前检查给友好报错)
    const { data: dup } = await supabase
        .from('stores')
        .select('id')
        .eq('name', data.name)
        .maybeSingle();
    if (dup) {
        redirect(
            '/admin/stores?err=' + encodeURIComponent(`已有同名门店"${data.name}"`),
        );
    }

    const { data: inserted, error } = await supabase
        .from('stores')
        .insert({
            name: data.name,
            full_name: data.full_name,
            overtime_rate: data.overtime_rate,
            full_attendance_bonus: data.full_attendance_bonus,
            sort_order: data.sort_order,
            is_active: data.is_active,
        })
        .select('id')
        .single();

    if (error) {
        redirect('/admin/stores?err=' + encodeURIComponent(error.message));
    }

    await writeAuditLog(supabase, {
        actorId: userId,
        actorName: userName,
        action: 'create_store',
        targetTable: 'stores',
        targetId: inserted?.id ?? null,
        afterData: data,
    });

    revalidatePath('/admin/stores');
    revalidatePath('/');
    redirect('/admin/stores?saved=' + encodeURIComponent(`已建店:${data.name}`));
}

// ============================================================
// 编辑门店
// ============================================================
export async function updateStoreAction(formData: FormData) {
    const { supabase, userId, userName } = await requireBoss();
    const storeId = String(formData.get('store_id') ?? '');
    if (!storeId) {
        redirect('/admin/stores?err=' + encodeURIComponent('缺少 store_id'));
    }

    const data = readStoreInputs(formData);
    const err = validate(data);
    if (err) {
        redirect(`/admin/stores/${storeId}/edit?err=` + encodeURIComponent(err));
    }

    // 拉旧值,用于 diff
    const { data: existing } = await supabase
        .from('stores')
        .select('name, full_name, overtime_rate, full_attendance_bonus, sort_order, is_active')
        .eq('id', storeId)
        .single();

    // 名字唯一性(排除自己)
    const { data: dup } = await supabase
        .from('stores')
        .select('id')
        .eq('name', data.name)
        .neq('id', storeId)
        .maybeSingle();
    if (dup) {
        redirect(
            `/admin/stores/${storeId}/edit?err=` +
                encodeURIComponent(`已有别的店叫"${data.name}"`),
        );
    }

    const { error } = await supabase
        .from('stores')
        .update({
            name: data.name,
            full_name: data.full_name,
            overtime_rate: data.overtime_rate,
            full_attendance_bonus: data.full_attendance_bonus,
            sort_order: data.sort_order,
            is_active: data.is_active,
        })
        .eq('id', storeId);

    if (error) {
        redirect(
            `/admin/stores/${storeId}/edit?err=` + encodeURIComponent(error.message),
        );
    }

    // ============================================================
    // 同步:店铺 is_active 变了的话,对应店长账号也跟着启停
    //   - is_active=false → 店长 public.users.is_active=false + auth.users 封禁
    //   - is_active=true  → 店长 public.users.is_active=true + auth.users 解封
    // ============================================================
    if (existing && existing.is_active !== data.is_active) {
        await syncManagerActiveState(supabase, storeId, data.is_active, userId, userName);
    }

    // audit:store update 本身
    if (existing) {
        const changes: Record<string, { from: unknown; to: unknown }> = {};
        for (const k of Object.keys(data) as (keyof typeof data)[]) {
            if ((existing as any)[k] !== data[k]) {
                changes[k] = { from: (existing as any)[k], to: data[k] };
            }
        }
        if (Object.keys(changes).length > 0) {
            await writeAuditLog(supabase, {
                actorId: userId,
                actorName: userName,
                action: 'update_store',
                targetTable: 'stores',
                targetId: storeId,
                beforeData: { store_name: existing.name, changes: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.from])) },
                afterData: { store_name: data.name, changes: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.to])) },
            });
        }
    }
    void computeDiff; // 引入了但暂时没用

    revalidatePath('/admin/stores');
    revalidatePath(`/admin/stores/${storeId}/edit`);
    revalidatePath(`/admin/managers`);
    revalidatePath(`/stores/${storeId}`);
    revalidatePath('/');
    redirect('/admin/stores?saved=' + encodeURIComponent(`已更新:${data.name}`));
}

// ============================================================
// 删除门店(硬删,前提:该店没有任何工资条历史)
// ============================================================
const ADMIN_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminHeaders = () => ({
    'Content-Type': 'application/json',
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
});

export async function deleteStoreAction(formData: FormData) {
    const { supabase, userId, userName } = await requireBoss();
    const storeId = String(formData.get('store_id') ?? '');
    const confirmed = String(formData.get('confirm') ?? '');

    if (!storeId) {
        redirect('/admin/stores?err=' + encodeURIComponent('缺少 store_id'));
    }
    if (!confirmed) {
        redirect(
            `/admin/stores/${storeId}/edit?err=` +
                encodeURIComponent('请勾选"我确认要删除"再点删除'),
        );
    }

    // 拉 store 信息(留 audit + 检查)
    const { data: store } = await supabase
        .from('stores')
        .select('name, full_name')
        .eq('id', storeId)
        .single();

    if (!store) {
        redirect('/admin/stores?err=' + encodeURIComponent('门店不存在'));
    }

    // 安全检查:有工资条则不允许硬删,建议停用
    const { count: entryCount } = await supabase
        .from('payroll_entries')
        .select('*', { count: 'exact', head: true })
        .eq('store_id', storeId);

    if ((entryCount ?? 0) > 0) {
        redirect(
            `/admin/stores/${storeId}/edit?err=` +
                encodeURIComponent(
                    `这家店有 ${entryCount} 条历史工资条,不能直接删。建议把"状态"改成"停用",历史数据保留。`,
                ),
        );
    }

    // 找该店所有店长。原则:
    //   - 该店长没有任何工资条提交记录 → 直接删除账号(干净)
    //   - 有过提交记录 → 保留账号,只置成停用 + 未分配(保留审计痕迹)
    const { data: managers } = await supabase
        .from('users')
        .select('id, name')
        .eq('store_id', storeId)
        .eq('role', 'manager');

    let deletedManagerCount = 0;
    let keptManagerCount = 0;

    for (const m of managers ?? []) {
        // 看有没有工资条提交记录
        const { count: submissionCount } = await supabase
            .from('payroll_entries')
            .select('*', { count: 'exact', head: true })
            .eq('submitted_by', m.id);

        if ((submissionCount ?? 0) === 0) {
            // 干净删:auth.users 删了之后 public.users 会随 FK 级联删
            const res = await fetch(`${ADMIN_URL}/${m.id}`, {
                method: 'DELETE',
                headers: adminHeaders(),
            });
            if (res.ok) {
                deletedManagerCount++;
            } else {
                // 删失败就降级到"停用+未分配"
                await supabase
                    .from('users')
                    .update({ store_id: null, is_active: false })
                    .eq('id', m.id);
                keptManagerCount++;
            }
        } else {
            // 有提交记录,保留但停用+解绑
            await supabase
                .from('users')
                .update({ store_id: null, is_active: false })
                .eq('id', m.id);
            await fetch(`${ADMIN_URL}/${m.id}`, {
                method: 'PUT',
                headers: adminHeaders(),
                body: JSON.stringify({ ban_duration: '876600h' }),
            });
            keptManagerCount++;
        }
    }

    // 删 store(store_finances 因 on delete cascade 自动跟着删)
    const { error } = await supabase
        .from('stores')
        .delete()
        .eq('id', storeId);

    if (error) {
        redirect(
            `/admin/stores/${storeId}/edit?err=` + encodeURIComponent(error.message),
        );
    }

    await writeAuditLog(supabase, {
        actorId: userId,
        actorName: userName,
        action: 'delete_store',
        targetTable: 'stores',
        targetId: storeId,
        beforeData: {
            name: store.name,
            full_name: store.full_name,
            deleted_manager_accounts: deletedManagerCount,
            kept_manager_accounts: keptManagerCount,
        },
    });

    revalidatePath('/admin/stores');
    revalidatePath('/admin/managers');
    revalidatePath('/');

    let msg = `已删店:${store.name}`;
    if (deletedManagerCount > 0) msg += ` · 删除 ${deletedManagerCount} 个店长账号`;
    if (keptManagerCount > 0) msg += ` · 保留 ${keptManagerCount} 个店长(有提交记录)`;
    redirect('/admin/stores?saved=' + encodeURIComponent(msg));
}

// ============================================================
// 同步店长启停 — 内部 helper
// ============================================================
async function syncManagerActiveState(
    supabase: Awaited<ReturnType<typeof requireBoss>>['supabase'],
    storeId: string,
    storeActive: boolean,
    actorId: string,
    actorName: string,
): Promise<void> {
    // 找该店所有店长
    const { data: managers } = await supabase
        .from('users')
        .select('id, name')
        .eq('store_id', storeId)
        .eq('role', 'manager');

    if (!managers || managers.length === 0) return;

    for (const m of managers) {
        // 更新 public.users.is_active
        await supabase
            .from('users')
            .update({ is_active: storeActive })
            .eq('id', m.id);

        // 同步 auth.users 的封禁状态
        await fetch(`${ADMIN_URL}/${m.id}`, {
            method: 'PUT',
            headers: adminHeaders(),
            body: JSON.stringify({
                ban_duration: storeActive ? 'none' : '876600h',
            }),
        });

        // audit
        await writeAuditLog(supabase, {
            actorId,
            actorName,
            action: 'toggle_manager',
            targetTable: 'users',
            targetId: m.id,
            afterData: {
                manager_name: m.name,
                is_active: storeActive,
                reason: storeActive ? '随店启用' : '随店停用',
            },
        });
    }
}
