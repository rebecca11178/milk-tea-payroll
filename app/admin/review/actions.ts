'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import {
    computePayroll,
    validatePayrollInput,
    type PayrollInput,
    type Position,
} from '@/lib/payroll-formula';
import { computeDiff, formatBossEditMarker, joinNotes } from '@/lib/notes';
import { writeAuditLog } from '@/lib/audit';
import { sendPushToUsers } from '@/lib/push';
import type { SupabaseClient } from '@supabase/supabase-js';

/** 找指定门店的店长 user_id 列表(active 的) */
async function getStoreManagerIds(
    supabase: SupabaseClient,
    storeId: string,
): Promise<string[]> {
    const { data } = await supabase
        .from('users')
        .select('id')
        .eq('store_id', storeId)
        .eq('role', 'manager')
        .eq('is_active', true);
    return (data ?? []).map((u) => u.id as string);
}

/** 找所有 active 老板 user_id */
async function getBossIds(supabase: SupabaseClient): Promise<string[]> {
    const { data } = await supabase
        .from('users')
        .select('id')
        .eq('role', 'boss')
        .eq('is_active', true);
    return (data ?? []).map((u) => u.id as string);
}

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
    return {
        supabase,
        userId: user.id,
        userName: me?.name ?? '老板',
    };
}

function groupUrl(periodId: string, storeId: string, extra = '') {
    return `/admin/review/${periodId}/${storeId}${extra}`;
}

// ============================================================
// 整店通过(把该(店,期)下所有提交/驳回条目变为 approved)
// ============================================================
export async function approveGroupAction(formData: FormData) {
    const { supabase, userId, userName } = await requireBoss();
    const periodId = String(formData.get('period_id') ?? '');
    const storeId = String(formData.get('store_id') ?? '');
    if (!periodId || !storeId) {
        redirect('/admin/review?err=' + encodeURIComponent('缺少参数'));
    }

    const now = new Date().toISOString();
    const { error, count } = await supabase
        .from('payroll_entries')
        .update({
            status: 'approved',
            reviewed_at: now,
            reviewed_by: userId,
            reject_reason: null,
        }, { count: 'exact' })
        .eq('period_id', periodId)
        .eq('store_id', storeId)
        .in('status', ['submitted', 'rejected', 'draft']);

    if (error) {
        redirect(groupUrl(periodId, storeId, '?err=' + encodeURIComponent(error.message)));
    }

    // 写 audit log(取店名 + 期号补上下文)
    const [{ data: store }, { data: period }] = await Promise.all([
        supabase.from('stores').select('name').eq('id', storeId).single(),
        supabase.from('payroll_periods').select('year_month').eq('id', periodId).single(),
    ]);
    await writeAuditLog(supabase, {
        actorId: userId,
        actorName: userName,
        action: 'approve_group',
        targetTable: 'payroll_entries',
        afterData: {
            period_id: periodId,
            store_id: storeId,
            store_name: store?.name,
            year_month: period?.year_month,
            entry_count: count ?? 0,
        },
    });

    revalidatePath('/admin/review');
    revalidatePath(groupUrl(periodId, storeId));
    revalidatePath('/admin/profit');
    revalidatePath('/admin/analytics');
    revalidatePath('/');

    // 推送通知给店长(成功 / 失败都不阻塞)
    try {
        const managerIds = await getStoreManagerIds(supabase, storeId);
        if (managerIds.length > 0) {
            await sendPushToUsers(managerIds, {
                title: '工资单已通过 ✓',
                body: `${store?.name ?? '门店'} · ${period?.year_month ?? ''} · ${count ?? 0} 名员工`,
                url: `/entries?month=${period?.year_month ?? ''}`,
                tag: `approve-${periodId}-${storeId}`,
            });
        }
    } catch {
        /* push 失败不影响主流程 */
    }

    redirect('/admin/review?reviewed=' + encodeURIComponent('整店已通过'));
}

// ============================================================
// 整店驳回 + 原因
// ============================================================
export async function rejectGroupAction(formData: FormData) {
    const periodId = String(formData.get('period_id') ?? '');
    const storeId = String(formData.get('store_id') ?? '');
    const reason = String(formData.get('reject_reason') ?? '').trim();

    if (!reason) {
        redirect(groupUrl(periodId, storeId, '?err=' + encodeURIComponent('请填驳回原因')));
    }

    const { supabase, userId, userName } = await requireBoss();
    const now = new Date().toISOString();

    const { error, count } = await supabase
        .from('payroll_entries')
        .update({
            status: 'rejected',
            reviewed_at: now,
            reviewed_by: userId,
            reject_reason: reason,
        }, { count: 'exact' })
        .eq('period_id', periodId)
        .eq('store_id', storeId)
        .in('status', ['submitted', 'approved', 'draft']);

    if (error) {
        redirect(groupUrl(periodId, storeId, '?err=' + encodeURIComponent(error.message)));
    }

    const [{ data: store }, { data: period }] = await Promise.all([
        supabase.from('stores').select('name').eq('id', storeId).single(),
        supabase.from('payroll_periods').select('year_month').eq('id', periodId).single(),
    ]);
    await writeAuditLog(supabase, {
        actorId: userId,
        actorName: userName,
        action: 'reject_group',
        targetTable: 'payroll_entries',
        afterData: {
            period_id: periodId,
            store_id: storeId,
            store_name: store?.name,
            year_month: period?.year_month,
            entry_count: count ?? 0,
            reject_reason: reason,
        },
    });

    revalidatePath('/admin/review');
    revalidatePath(groupUrl(periodId, storeId));
    revalidatePath('/admin/profit');
    revalidatePath('/admin/analytics');
    revalidatePath('/');

    // 推送通知给店长
    try {
        const managerIds = await getStoreManagerIds(supabase, storeId);
        if (managerIds.length > 0) {
            await sendPushToUsers(managerIds, {
                title: '工资单被驳回 ⚠',
                body: `${store?.name ?? '门店'} · ${period?.year_month ?? ''} · 原因:${reason.slice(0, 40)}`,
                url: `/entries?month=${period?.year_month ?? ''}`,
                tag: `reject-${periodId}-${storeId}`,
            });
        }
    } catch {
        /* push 失败不影响主流程 */
    }

    redirect('/admin/review?reviewed=' + encodeURIComponent('整店已驳回'));
}

// ============================================================
// 批量整店驳回(一次驳回多个店铺,共用同一份原因)
//   formData:
//     period_id: string
//     store_ids: 逗号分隔的多个 store_id
//     reject_reason: string
// ============================================================
export async function batchRejectGroupsAction(formData: FormData) {
    const periodId = String(formData.get('period_id') ?? '');
    const storeIdsField = String(formData.get('store_ids') ?? '').trim();
    const reason = String(formData.get('reject_reason') ?? '').trim();

    if (!periodId) {
        redirect('/admin/review?err=' + encodeURIComponent('缺少 period_id'));
    }
    if (!reason) {
        redirect(
            `/admin/review?period=${periodId}&err=` +
                encodeURIComponent('请填驳回原因'),
        );
    }

    const storeIds = storeIdsField.split(',').map((s) => s.trim()).filter(Boolean);
    if (storeIds.length === 0) {
        redirect(
            `/admin/review?period=${periodId}&err=` +
                encodeURIComponent('没有选中任何店'),
        );
    }

    const { supabase, userId, userName } = await requireBoss();
    const now = new Date().toISOString();

    const { error, count } = await supabase
        .from('payroll_entries')
        .update(
            {
                status: 'rejected',
                reviewed_at: now,
                reviewed_by: userId,
                reject_reason: reason,
            },
            { count: 'exact' },
        )
        .eq('period_id', periodId)
        .in('store_id', storeIds)
        .in('status', ['submitted', 'approved', 'draft']);

    if (error) {
        redirect(
            `/admin/review?period=${periodId}&err=` +
                encodeURIComponent(error.message),
        );
    }

    // audit:每个店一条记录
    const [{ data: stores }, { data: period }] = await Promise.all([
        supabase.from('stores').select('id, name').in('id', storeIds),
        supabase.from('payroll_periods').select('year_month').eq('id', periodId).single(),
    ]);
    for (const sid of storeIds) {
        const storeName = stores?.find((s) => s.id === sid)?.name ?? '—';
        await writeAuditLog(supabase, {
            actorId: userId,
            actorName: userName,
            action: 'reject_group',
            targetTable: 'payroll_entries',
            afterData: {
                period_id: periodId,
                store_id: sid,
                store_name: storeName,
                year_month: period?.year_month,
                reject_reason: reason,
                batch: true,
            },
        });
    }

    revalidatePath('/admin/review');
    revalidatePath('/admin/profit');
    revalidatePath('/admin/analytics');
    revalidatePath('/');
    redirect(
        `/admin/review?period=${periodId}&reviewed=` +
            encodeURIComponent(`已批量驳回 ${storeIds.length} 家店(共 ${count ?? 0} 条)`),
    );
}

// ============================================================
// 老板改单个员工字段(任何状态都能改,改完不影响组状态)
// ============================================================
export async function updateEntry(
    formData: FormData,
): Promise<{ ok?: true; error?: string; groupUrl?: string }> {
    const { supabase, userId, userName } = await requireBoss();
    const entryId = String(formData.get('entry_id'));
    if (!entryId) return { error: '缺少 entry_id' };

    // 拉旧值,等下算 diff 用
    const { data: existing } = await supabase
        .from('payroll_entries')
        .select(
            'period_id, store_id, employee_name, position, standard_attendance_days, actual_attendance, base_salary, give_full_attendance_bonus, overtime_hours, extra_attendance_pay, holiday_days, night_shift_bonus, profit_management, reward, seniority_bonus, social_security_subsidy, housing_subsidy, trial_work_pay, penalty, utility_fee, notes',
        )
        .eq('id', entryId)
        .single();
    if (!existing) return { error: '工资条不存在' };

    // 拉老板姓名
    const { data: bossProfile } = await supabase
        .from('users')
        .select('name')
        .eq('id', userId)
        .single();
    const bossName = bossProfile?.name ?? '老板';

    const { data: period } = await supabase
        .from('payroll_periods')
        .select('standard_attendance_days')
        .eq('id', existing.period_id)
        .single();
    const { data: store } = await supabase
        .from('stores')
        .select('overtime_rate, full_attendance_bonus')
        .eq('id', existing.store_id)
        .single();
    if (!period || !store) return { error: '基础数据缺失' };

    const num = (k: string) => Number(formData.get(k) ?? 0);
    const stdAtt = num('standard_attendance_days') ||
        (existing as { standard_attendance_days?: number }).standard_attendance_days ||
        period.standard_attendance_days;
    const input: PayrollInput = {
        position: String(formData.get('position')) as Position,
        standardAttendance: stdAtt,
        actualAttendance: num('actual_attendance'),
        baseSalary: num('base_salary'),
        overtimeHours: num('overtime_hours'),
        extraAttendancePay: num('extra_attendance_pay'),
        holidayDays: num('holiday_days'),
        nightShiftBonus: num('night_shift_bonus'),
        profitManagement: num('profit_management'),
        reward: num('reward'),
        seniorityBonus: num('seniority_bonus'),
        socialSecuritySubsidy: num('social_security_subsidy'),
        housingSubsidy: num('housing_subsidy'),
        trialWorkPay: num('trial_work_pay'),
        penalty: num('penalty'),
        utilityFee: num('utility_fee'),
        overtimeRate: Number(store.overtime_rate),
        fullAttendanceBonus: Number(store.full_attendance_bonus),
        giveFullAttendanceBonus: String(formData.get('give_full_attendance_bonus')) === '1',
    };

    const errs = validatePayrollInput(input);
    if (errs.length > 0) return { error: errs.join('; ') };

    const result = computePayroll(input);
    const employeeName = String(formData.get('employee_name') ?? '').trim();
    if (!employeeName) return { error: '员工姓名不能为空' };

    // 算 diff,生成老板修改标记
    const newFields = {
        employee_name: employeeName,
        position: input.position,
        standard_attendance_days: input.standardAttendance,
        actual_attendance: input.actualAttendance,
        base_salary: input.baseSalary,
        give_full_attendance_bonus: input.giveFullAttendanceBonus,
        overtime_hours: input.overtimeHours,
        extra_attendance_pay: input.extraAttendancePay,
        holiday_days: input.holidayDays,
        night_shift_bonus: input.nightShiftBonus,
        profit_management: input.profitManagement,
        reward: input.reward,
        seniority_bonus: input.seniorityBonus,
        social_security_subsidy: input.socialSecuritySubsidy,
        housing_subsidy: input.housingSubsidy,
        trial_work_pay: input.trialWorkPay,
        penalty: input.penalty,
        utility_fee: input.utilityFee,
    };
    const diff = computeDiff(existing as Record<string, unknown>, newFields);
    const marker = formatBossEditMarker(diff, bossName);
    // notes 字段:老板在 form 里填的内容 + 自动标记
    const bossInput = String(formData.get('notes') ?? '').trim();
    const finalNotes = joinNotes(bossInput, marker);

    const { error } = await supabase
        .from('payroll_entries')
        .update({
            ...newFields,
            attendance_pay: result.attendancePay,
            full_attendance_bonus_pay: result.fullAttendanceBonusPay,
            overtime_pay: result.overtimePay,
            holiday_pay: result.holidayPay,
            total_payable: result.totalPayable,
            net_pay: result.netPay,
            notes: finalNotes,
        })
        .eq('id', entryId);

    if (error) return { error: error.message };

    // audit:只在真的有 diff 时记
    if (diff.length > 0) {
        await writeAuditLog(supabase, {
            actorId: userId,
            actorName: userName,
            action: 'update_entry_boss',
            targetTable: 'payroll_entries',
            targetId: entryId,
            beforeData: { employee_name: existing.employee_name, fields: Object.fromEntries(diff.map((d) => [d.field, d.oldVal])) },
            afterData: { employee_name: employeeName, fields: Object.fromEntries(diff.map((d) => [d.field, d.newVal])) },
        });
    }

    const gUrl = groupUrl(existing.period_id, existing.store_id);
    revalidatePath('/admin/review');
    revalidatePath(gUrl);
    revalidatePath('/admin/profit');
    revalidatePath('/admin/analytics');
    revalidatePath('/');
    return { ok: true, groupUrl: gUrl };
}
