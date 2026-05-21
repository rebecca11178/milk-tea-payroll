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
import { computeDiff } from '@/lib/notes';
import { writeAuditLog } from '@/lib/audit';
import { isProfitManagementBossOnly } from '@/lib/period';

// ============================================================
// 仅店长可用
// ============================================================
async function requireManager() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const { data: me } = await supabase
        .from('users')
        .select('id, name, role, store_id')
        .eq('id', user.id)
        .single();
    if (me?.role !== 'manager' || !me.store_id) redirect('/');

    return {
        supabase,
        userId: user.id,
        userName: me?.name ?? '店长',
        storeId: me.store_id as string,
    };
}

// ============================================================
// 一键整店提交
//   把(自己店, period_id)下所有 draft/rejected 条目变成 submitted
// ============================================================
export async function submitAllAction(formData: FormData) {
    const { supabase, userId, userName, storeId } = await requireManager();
    const periodId = String(formData.get('period_id') ?? '');
    if (!periodId) {
        redirect('/entries?err=' + encodeURIComponent('缺少 period_id'));
    }

    // 校验 period 是 open 的
    const { data: period } = await supabase
        .from('payroll_periods')
        .select('status')
        .eq('id', periodId)
        .single();
    if (!period || period.status !== 'open') {
        redirect('/entries?err=' + encodeURIComponent('工资期未开放'));
    }

    // 拉本店本期所有条目
    const { data: entries } = await supabase
        .from('payroll_entries')
        .select('id, status')
        .eq('store_id', storeId)
        .eq('period_id', periodId);

    if (!entries || entries.length === 0) {
        redirect('/entries?err=' + encodeURIComponent('还没有员工,先添加再提交'));
    }

    const editableIds = entries
        .filter((e) => e.status === 'draft' || e.status === 'rejected')
        .map((e) => e.id);

    if (editableIds.length === 0) {
        redirect('/entries?err=' + encodeURIComponent('没有可提交的条目'));
    }

    const now = new Date().toISOString();
    const { error } = await supabase
        .from('payroll_entries')
        .update({
            status: 'submitted',
            submitted_at: now,
            submitted_by: userId,
            reject_reason: null, // 重交时清掉旧的驳回原因
        })
        .in('id', editableIds);

    if (error) {
        redirect('/entries?err=' + encodeURIComponent(error.message));
    }

    // audit
    const { data: periodForLog } = await supabase
        .from('payroll_periods').select('year_month').eq('id', periodId).single();
    await writeAuditLog(supabase, {
        actorId: userId,
        actorName: userName,
        action: 'submit_group',
        targetTable: 'payroll_entries',
        afterData: {
            period_id: periodId,
            store_id: storeId,
            year_month: periodForLog?.year_month,
            entry_count: editableIds.length,
        },
    });

    revalidatePath('/entries');
    revalidatePath('/admin/review');
    revalidatePath('/');
    redirect(`/entries?month=${periodForLog?.year_month ?? ''}&saved=submit`);
}

// ============================================================
// 删除单条(店长)
//   RLS 默认只允许删 draft;rejected 状态我们用 service_role 绕过
// ============================================================
export async function deleteEntryAction(formData: FormData) {
    const { supabase, userId, userName, storeId } = await requireManager();
    const entryId = String(formData.get('entry_id') ?? '');
    if (!entryId) redirect('/entries?err=' + encodeURIComponent('缺少 entry_id'));

    // 校验:必须是自己店,且状态是 draft 或 rejected
    const { data: entry } = await supabase
        .from('payroll_entries')
        .select(
            'store_id, status, period_id, employee_name, position, total_payable, net_pay, payroll_periods(year_month)',
        )
        .eq('id', entryId)
        .single();
    if (!entry || entry.store_id !== storeId) {
        redirect('/entries?err=' + encodeURIComponent('无权删除'));
    }
    if (!['draft', 'rejected'].includes(entry.status)) {
        redirect('/entries?err=' + encodeURIComponent('已提交的条目无法删除'));
    }

    // 用 service_role 删(绕过 RLS 的"只能删 draft"限制)
    const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/payroll_entries?id=eq.${entryId}`,
        {
            method: 'DELETE',
            headers: {
                apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
                Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY!}`,
            },
        },
    );

    if (!res.ok) {
        const t = await res.text();
        redirect('/entries?err=' + encodeURIComponent('删除失败:' + t));
    }

    await writeAuditLog(supabase, {
        actorId: userId,
        actorName: userName,
        action: 'delete_entry',
        targetTable: 'payroll_entries',
        targetId: entryId,
        beforeData: {
            employee_name: entry.employee_name,
            position: entry.position,
            total_payable: entry.total_payable,
            net_pay: entry.net_pay,
        },
    });

    revalidatePath('/entries');
    revalidatePath('/admin/review');
    revalidatePath('/');
    const ym = (entry.payroll_periods as unknown as { year_month: string } | null)
        ?.year_month;
    redirect(`/entries?month=${ym ?? ''}&saved=delete`);
}

// ============================================================
// 批量删除(店长)
//   一次性删除多个 draft / rejected 状态的条目
//   formData: entry_ids = JSON.stringify([...]) 或多个 entry_id_xxx
// ============================================================
export async function batchDeleteEntriesAction(formData: FormData) {
    const { supabase, userId, userName, storeId } = await requireManager();

    // 接受两种格式:逗号分隔字符串 或 多个 entry_id 字段
    const idsField = String(formData.get('entry_ids') ?? '').trim();
    let ids: string[] = [];
    if (idsField) {
        ids = idsField.split(',').map((s) => s.trim()).filter(Boolean);
    } else {
        ids = formData.getAll('entry_id').map(String).filter(Boolean);
    }

    if (ids.length === 0) {
        redirect('/entries?err=' + encodeURIComponent('没有选中任何条目'));
    }

    // 校验:这些条目必须都是自己店,且都是 draft/rejected
    const { data: entries } = await supabase
        .from('payroll_entries')
        .select(
            'id, store_id, status, period_id, employee_name, position, total_payable, net_pay, payroll_periods(year_month)',
        )
        .in('id', ids);

    if (!entries || entries.length === 0) {
        redirect('/entries?err=' + encodeURIComponent('条目不存在'));
    }

    const bad = entries.find(
        (e) =>
            e.store_id !== storeId ||
            !['draft', 'rejected'].includes(e.status),
    );
    if (bad) {
        redirect(
            '/entries?err=' +
                encodeURIComponent('选中条目里有不可删除的(非本店 或 已提交)'),
        );
    }

    // 用 service_role 删(绕过 RLS 的"只能删 draft"限制)
    const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/payroll_entries?id=in.(${ids.join(',')})`,
        {
            method: 'DELETE',
            headers: {
                apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
                Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY!}`,
            },
        },
    );
    if (!res.ok) {
        const t = await res.text();
        redirect('/entries?err=' + encodeURIComponent('批量删除失败:' + t));
    }

    // audit:每删一个写一条
    for (const e of entries) {
        await writeAuditLog(supabase, {
            actorId: userId,
            actorName: userName,
            action: 'delete_entry',
            targetTable: 'payroll_entries',
            targetId: e.id,
            beforeData: {
                employee_name: e.employee_name,
                position: e.position,
                total_payable: e.total_payable,
                net_pay: e.net_pay,
                batch: true,
            },
        });
    }

    revalidatePath('/entries');
    revalidatePath('/admin/review');
    revalidatePath('/');
    const ym = (entries[0].payroll_periods as unknown as { year_month: string } | null)?.year_month;
    redirect(
        `/entries?month=${ym ?? ''}&saved=` +
            encodeURIComponent(`已批量删除 ${entries.length} 名员工`),
    );
}

// ============================================================
// 店长编辑自己的条目
// ============================================================
export async function updateOwnEntry(
    fd: FormData,
): Promise<{ ok?: true; error?: string }> {
    const { supabase, userId, userName, storeId } = await requireManager();
    const entryId = String(fd.get('entry_id') ?? '');
    if (!entryId) return { error: '缺少 entry_id' };

    // 校验:必须是自己店,且状态可改
    const { data: existing } = await supabase
        .from('payroll_entries')
        .select(
            'store_id, status, period_id, employee_name, position, actual_attendance, base_salary, overtime_hours, extra_attendance_pay, holiday_days, night_shift_bonus, profit_management, reward, seniority_bonus, social_security_subsidy, housing_subsidy, trial_work_pay, penalty, utility_fee',
        )
        .eq('id', entryId)
        .single();
    if (!existing || existing.store_id !== storeId) {
        return { error: '无权编辑' };
    }
    if (!['draft', 'rejected'].includes(existing.status)) {
        return { error: '已提交的条目无法编辑' };
    }

    const { data: period } = await supabase
        .from('payroll_periods')
        .select('standard_attendance_days, status, year_month')
        .eq('id', existing.period_id)
        .single();
    if (!period) return { error: '工资期不存在' };
    if (period.status !== 'open') return { error: '工资期未开放' };

    // 2026-05 起,利润管理由老板填写。店长编辑时保留原值,不接受前端传入。
    const pmBossOnly = isProfitManagementBossOnly(period.year_month);

    const { data: store } = await supabase
        .from('stores')
        .select('overtime_rate, full_attendance_bonus')
        .eq('id', existing.store_id)
        .single();
    if (!store) return { error: '门店不存在' };

    const num = (k: string) => Number(fd.get(k) ?? 0);
    const stdAtt = num('standard_attendance_days') || period.standard_attendance_days;
    const input: PayrollInput = {
        position: String(fd.get('position')) as Position,
        standardAttendance: stdAtt,
        actualAttendance: num('actual_attendance'),
        baseSalary: num('base_salary'),
        overtimeHours: num('overtime_hours'),
        extraAttendancePay: num('extra_attendance_pay'),
        holidayDays: num('holiday_days'),
        nightShiftBonus: num('night_shift_bonus'),
        profitManagement: pmBossOnly
            ? Number(existing.profit_management ?? 0)
            : num('profit_management'),
        reward: num('reward'),
        seniorityBonus: num('seniority_bonus'),
        socialSecuritySubsidy: num('social_security_subsidy'),
        housingSubsidy: num('housing_subsidy'),
        trialWorkPay: num('trial_work_pay'),
        penalty: num('penalty'),
        utilityFee: num('utility_fee'),
        overtimeRate: Number(store.overtime_rate),
        fullAttendanceBonus: Number(store.full_attendance_bonus),
        giveFullAttendanceBonus: String(fd.get('give_full_attendance_bonus')) === '1',
    };

    const errs = validatePayrollInput(input);
    if (errs.length > 0) return { error: errs.join('; ') };

    const result = computePayroll(input);
    const employeeName = String(fd.get('employee_name') ?? '').trim();
    if (!employeeName) return { error: '员工姓名不能为空' };

    const { error } = await supabase
        .from('payroll_entries')
        .update({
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
            attendance_pay: result.attendancePay,
            full_attendance_bonus_pay: result.fullAttendanceBonusPay,
            overtime_pay: result.overtimePay,
            holiday_pay: result.holidayPay,
            total_payable: result.totalPayable,
            net_pay: result.netPay,
            notes: String(fd.get('notes') ?? '').trim() || null,
        })
        .eq('id', entryId);

    if (error) return { error: error.message };

    // audit:diff 化
    const newFields = {
        employee_name: employeeName,
        position: input.position,
        actual_attendance: input.actualAttendance,
        base_salary: input.baseSalary,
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
    if (diff.length > 0) {
        await writeAuditLog(supabase, {
            actorId: userId,
            actorName: userName,
            action: 'update_entry_own',
            targetTable: 'payroll_entries',
            targetId: entryId,
            beforeData: { employee_name: existing.employee_name, fields: Object.fromEntries(diff.map((d) => [d.field, d.oldVal])) },
            afterData: { employee_name: employeeName, fields: Object.fromEntries(diff.map((d) => [d.field, d.newVal])) },
        });
    }

    revalidatePath('/entries');
    revalidatePath(`/entries/${entryId}/edit`);
    return { ok: true };
}
