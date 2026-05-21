'use server';

import { createClient } from '@/lib/supabase/server';
import {
    computePayroll,
    validatePayrollInput,
    type PayrollInput,
    type Position,
} from '@/lib/payroll-formula';
import { writeAuditLog } from '@/lib/audit';
import { isProfitManagementBossOnly } from '@/lib/period';

const num = (fd: FormData, k: string) => Number(fd.get(k) ?? 0);

/**
 * 提交工资条目 — 服务端用同一份公式重算,以服务端结果为准
 * action='draft' → 存草稿(可继续改)
 * action='submit' → 提交给老板审核
 */
export async function submitEntry(
    fd: FormData,
): Promise<{ ok?: true; error?: string }> {
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: '未登录' };

    const { data: me } = await supabase
        .from('users')
        .select('name, role, store_id')
        .eq('id', user.id)
        .single();
    if (me?.role !== 'manager') return { error: '只有店长可以填报' };
    const userName = me?.name ?? '店长';

    const period_id = String(fd.get('period_id') ?? '');
    const store_id = String(fd.get('store_id') ?? '');
    if (store_id !== me.store_id) {
        return { error: '不能为其他门店填报' };
    }

    const { data: period } = await supabase
        .from('payroll_periods')
        .select('standard_attendance_days, status, year_month')
        .eq('id', period_id)
        .single();
    if (!period) return { error: '工资期不存在' };
    if (period.status !== 'open') return { error: '当前工资期未开放填报' };

    // 2026-05 起,利润管理由老板填写,店长端置零(防止前端被改)
    const pmBossOnly = isProfitManagementBossOnly(period.year_month);

    const { data: store } = await supabase
        .from('stores')
        .select('overtime_rate, full_attendance_bonus')
        .eq('id', store_id)
        .single();
    if (!store) return { error: '门店不存在' };

    // 应出勤天数:优先用 form 里店长填的,没填就回退到 period 默认
    const stdAtt = num(fd, 'standard_attendance_days') || period.standard_attendance_days;

    const input: PayrollInput = {
        position: String(fd.get('position')) as Position,
        standardAttendance: stdAtt,
        actualAttendance: num(fd, 'actual_attendance'),
        baseSalary: num(fd, 'base_salary'),
        overtimeHours: num(fd, 'overtime_hours'),
        extraAttendancePay: num(fd, 'extra_attendance_pay'),
        holidayDays: num(fd, 'holiday_days'),
        nightShiftBonus: num(fd, 'night_shift_bonus'),
        profitManagement: pmBossOnly ? 0 : num(fd, 'profit_management'),
        reward: num(fd, 'reward'),
        seniorityBonus: num(fd, 'seniority_bonus'),
        socialSecuritySubsidy: num(fd, 'social_security_subsidy'),
        housingSubsidy: num(fd, 'housing_subsidy'),
        trialWorkPay: num(fd, 'trial_work_pay'),
        penalty: num(fd, 'penalty'),
        utilityFee: num(fd, 'utility_fee'),
        overtimeRate: Number(store.overtime_rate),
        fullAttendanceBonus: Number(store.full_attendance_bonus),
        giveFullAttendanceBonus: String(fd.get('give_full_attendance_bonus')) === '1',
    };

    const errs = validatePayrollInput(input);
    if (errs.length > 0) return { error: errs.join('; ') };

    // ⚠️ 服务端重算 — 不信任客户端结果
    const result = computePayroll(input);

    // 新模型:店长添加员工时永远存草稿,整店一次性提交在 /entries 页发生
    const status = 'draft';
    const employeeName = String(fd.get('employee_name') ?? '').trim();
    if (!employeeName) return { error: '员工姓名不能为空' };

    // 如果该(店,期)已经有 submitted 或 approved 条目,不允许再加
    const { data: blockers } = await supabase
        .from('payroll_entries')
        .select('status')
        .eq('period_id', period_id)
        .eq('store_id', store_id)
        .in('status', ['submitted', 'approved']);
    if (blockers && blockers.length > 0) {
        return {
            error:
                blockers[0].status === 'approved'
                    ? '本月已审核通过,无法再添加员工'
                    : '本月已提交,需等审核完成后再添加',
        };
    }

    const { data: inserted, error } = await supabase
        .from('payroll_entries')
        .insert({
            period_id,
            store_id,
            submitted_by: user.id,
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
            status,
            submitted_at: null,
            notes: String(fd.get('notes') ?? '').trim() || null,
        })
        .select('id')
        .single();

    if (error) return { error: error.message };

    // audit
    await writeAuditLog(supabase, {
        actorId: user.id,
        actorName: userName,
        action: 'create_entry',
        targetTable: 'payroll_entries',
        targetId: inserted?.id ?? null,
        afterData: {
            employee_name: employeeName,
            position: input.position,
            total_payable: result.totalPayable,
            net_pay: result.netPay,
            store_id,
            period_id,
        },
    });

    return { ok: true };
}
