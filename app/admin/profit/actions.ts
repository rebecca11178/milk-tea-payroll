'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/audit';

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

/**
 * 批量保存一个月份下 7 家店的月收支
 * formData 里:
 *   period_id: string
 *   revenue_<store_id>: number
 *   expense_<store_id>: number
 *   wages_<store_id>:   number
 */
export async function saveFinancesAction(formData: FormData) {
    const { supabase, userId, userName } = await requireBoss();
    const periodId = String(formData.get('period_id') ?? '');
    if (!periodId) {
        redirect('/admin/profit?err=' + encodeURIComponent('缺少 period_id'));
    }

    // 收集所有 revenue_xxx / expense_xxx / wages_xxx
    const records: { period_id: string; store_id: string; revenue: number; expense: number; wages: number; updated_by: string }[] = [];
    const storeIds = new Set<string>();
    for (const key of formData.keys()) {
        if (key.startsWith('revenue_')) storeIds.add(key.slice('revenue_'.length));
        if (key.startsWith('expense_')) storeIds.add(key.slice('expense_'.length));
        if (key.startsWith('wages_'))   storeIds.add(key.slice('wages_'.length));
    }

    for (const sid of storeIds) {
        const revenue = Number(formData.get(`revenue_${sid}`) ?? 0);
        const expense = Number(formData.get(`expense_${sid}`) ?? 0);
        const wages = Number(formData.get(`wages_${sid}`) ?? 0);
        records.push({
            period_id: periodId,
            store_id: sid,
            revenue: Number.isFinite(revenue) ? revenue : 0,
            expense: Number.isFinite(expense) ? expense : 0,
            wages: Number.isFinite(wages) ? wages : 0,
            updated_by: userId,
        });
    }

    if (records.length === 0) {
        redirect('/admin/profit?err=' + encodeURIComponent('没有可保存的数据'));
    }

    // upsert(on conflict period_id+store_id)
    const { error } = await supabase
        .from('store_finances')
        .upsert(records, { onConflict: 'period_id,store_id' });

    if (error) {
        redirect(
            '/admin/profit?period=' +
                periodId +
                '&err=' +
                encodeURIComponent(error.message),
        );
    }

    // audit
    await writeAuditLog(supabase, {
        actorId: userId,
        actorName: userName,
        action: 'update_store',
        targetTable: 'stores',
        afterData: {
            kind: 'finances_bulk_save',
            period_id: periodId,
            store_count: records.length,
        },
    });

    revalidatePath('/admin/profit');
    redirect(
        '/admin/profit?period=' +
            periodId +
            '&saved=' +
            encodeURIComponent(`已保存 ${records.length} 家店的本月收支`),
    );
}
