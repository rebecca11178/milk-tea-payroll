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

    // audit:用 simple diff(注意 computeDiff 是针对 entries 字段的,这里我们 inline)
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
    revalidatePath(`/stores/${storeId}`);
    revalidatePath('/');
    redirect('/admin/stores?saved=' + encodeURIComponent(`已更新:${data.name}`));
}
