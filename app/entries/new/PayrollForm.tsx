'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    computePayroll,
    ALL_POSITIONS,
    type Position,
    type PayrollInput,
} from '@/lib/payroll-formula';
import { submitEntry } from './actions';
import { isProfitManagementBossOnly } from '@/lib/period';

type Period = {
    id: string;
    year_month: string;
    standard_attendance_days: number;
    open_date: string;
    close_date: string;
};

type Store = {
    id: string;
    name: string;
    full_name: string | null;
    overtime_rate: number;
    full_attendance_bonus: number;
};

const fmtMoney = (v: number) =>
    `¥${v.toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export function PayrollForm({
    period,
    store,
}: {
    period: Period;
    store: Store;
    managerName: string;
}) {
    const router = useRouter();

    // === 表单状态 ===
    const [employeeName, setEmployeeName] = useState('');
    const [position, setPosition] = useState<Position>('店长');
    const [standardAttendance, setStandardAttendance] = useState(
        period.standard_attendance_days,
    );
    const [actualAttendance, setActualAttendance] = useState(
        period.standard_attendance_days,
    );
    const [baseSalary, setBaseSalary] = useState(0);
    const [giveFullAttendanceBonus, setGiveFullAttendanceBonus] = useState(false);
    const [overtimeHours, setOvertimeHours] = useState(0);
    const [extraAttendancePay, setExtraAttendancePay] = useState(0);
    const [holidayDays, setHolidayDays] = useState(0);
    const [nightShiftBonus, setNightShiftBonus] = useState(0);
    const [profitManagement, setProfitManagement] = useState(0);
    const [reward, setReward] = useState(0);
    const [seniorityBonus, setSeniorityBonus] = useState(0);
    const [socialSecuritySubsidy, setSocialSecuritySubsidy] = useState(0);
    const [housingSubsidy, setHousingSubsidy] = useState(0);
    const [trialWorkPay, setTrialWorkPay] = useState(0);
    const [penalty, setPenalty] = useState(0);
    const [utilityFee, setUtilityFee] = useState(0);
    const [notes, setNotes] = useState('');

    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState('');

    const input: PayrollInput = {
        position,
        standardAttendance,
        actualAttendance,
        baseSalary,
        overtimeHours,
        extraAttendancePay,
        holidayDays,
        nightShiftBonus,
        profitManagement,
        reward,
        seniorityBonus,
        socialSecuritySubsidy,
        housingSubsidy,
        trialWorkPay,
        penalty,
        utilityFee,
        overtimeRate: store.overtime_rate,
        fullAttendanceBonus: store.full_attendance_bonus,
        giveFullAttendanceBonus,
    };

    const result = useMemo(
        () => computePayroll(input),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [
            position,
            standardAttendance,
            actualAttendance,
            baseSalary,
            giveFullAttendanceBonus,
            overtimeHours,
            extraAttendancePay,
            holidayDays,
            nightShiftBonus,
            profitManagement,
            reward,
            seniorityBonus,
            socialSecuritySubsidy,
            housingSubsidy,
            trialWorkPay,
            penalty,
            utilityFee,
        ],
    );

    async function handleAdd() {
        setErr('');
        if (!employeeName.trim()) {
            setErr('员工姓名不能填空');
            return;
        }
        setSaving(true);

        const fd = new FormData();
        fd.set('period_id', period.id);
        fd.set('store_id', store.id);
        fd.set('action', 'draft');
        fd.set('employee_name', employeeName.trim());
        fd.set('position', position);
        fd.set('standard_attendance_days', String(standardAttendance));
        fd.set('actual_attendance', String(actualAttendance));
        fd.set('base_salary', String(baseSalary));
        fd.set('give_full_attendance_bonus', giveFullAttendanceBonus ? '1' : '0');
        fd.set('overtime_hours', String(overtimeHours));
        fd.set('extra_attendance_pay', String(extraAttendancePay));
        fd.set('holiday_days', String(holidayDays));
        fd.set('night_shift_bonus', String(nightShiftBonus));
        fd.set('profit_management', String(profitManagement));
        fd.set('reward', String(reward));
        fd.set('seniority_bonus', String(seniorityBonus));
        fd.set('social_security_subsidy', String(socialSecuritySubsidy));
        fd.set('housing_subsidy', String(housingSubsidy));
        fd.set('trial_work_pay', String(trialWorkPay));
        fd.set('penalty', String(penalty));
        fd.set('utility_fee', String(utilityFee));
        fd.set('notes', notes);

        const res = await submitEntry(fd);
        setSaving(false);

        if (res?.error) {
            setErr(res.error);
            return;
        }
        router.push(`/entries?month=${period.year_month}&saved=add`);
    }

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-6xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                <header className="mb-8">
                    <Link
                        href={`/entries?month=${period.year_month}`}
                        className="text-[11px] uppercase tracking-[0.3em] font-mono hover:opacity-70 transition"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        ← Roster
                    </Link>
                    <div
                        className="text-[10px] uppercase tracking-[0.4em] font-mono mt-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Add Employee · {period.year_month}
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            填报工资
                        </h1>
                        <div
                            className="h-px flex-1 mb-2"
                            style={{ background: 'var(--color-border-strong)' }}
                        />
                        <span
                            className="text-xs uppercase tracking-widest font-mono"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            {store.name}
                        </span>
                    </div>
                    <p
                        className="text-xs mt-2 font-mono"
                        style={{ color: 'var(--color-text-dim)' }}
                    >
                        窗口 {period.open_date} → {period.close_date}
                    </p>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
                    {/* === 左:表单 === */}
                    <div className="bg-white rounded-bubble shadow-leaf p-6 space-y-5">
                        <SectionTitle emoji="👤">员工基本</SectionTitle>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <Field label="员工姓名 *">
                                <input
                                    type="text"
                                    value={employeeName}
                                    onChange={(e) => setEmployeeName(e.target.value)}
                                    className={fieldCls}
                                    placeholder="张三"
                                />
                            </Field>
                            <Field label="岗位 *">
                                <select
                                    value={position}
                                    onChange={(e) => setPosition(e.target.value as Position)}
                                    className={fieldCls}
                                >
                                    {ALL_POSITIONS.map((p) => (
                                        <option key={p}>{p}</option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="应出勤天数">
                                <Num value={standardAttendance} onChange={setStandardAttendance} step="1" />
                            </Field>
                            <Field
                                label={`实际出勤 (应 ${standardAttendance})`}
                            >
                                <Num value={actualAttendance} onChange={setActualAttendance} step="0.5" />
                            </Field>
                            <Field label="基础工资">
                                <Num value={baseSalary} onChange={setBaseSalary} step="1" />
                            </Field>
                            <Field label={`全勤奖 (¥${store.full_attendance_bonus} 元/给)`}>
                                <select
                                    value={giveFullAttendanceBonus ? 'yes' : 'no'}
                                    onChange={(e) => setGiveFullAttendanceBonus(e.target.value === 'yes')}
                                    className={fieldCls}
                                >
                                    <option value="no">○ 不发全勤奖</option>
                                    <option value="yes">● 发全勤奖 ¥{store.full_attendance_bonus}</option>
                                </select>
                            </Field>
                        </div>

                        <SectionTitle emoji="⏰">加班 & 节日</SectionTitle>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <Field
                                label={`加班小时 (¥${store.overtime_rate}/h)`}
                            >
                                <Num value={overtimeHours} onChange={setOvertimeHours} step="0.5" />
                            </Field>
                            <Field label="多出勤工资(手填)">
                                <Num value={extraAttendancePay} onChange={setExtraAttendancePay} step="1" />
                            </Field>
                            <Field label="节日天数">
                                <Num value={holidayDays} onChange={setHolidayDays} step="0.5" />
                            </Field>
                            <Field label="夜班/通宵补贴">
                                <Num value={nightShiftBonus} onChange={setNightShiftBonus} step="1" />
                            </Field>
                        </div>

                        <SectionTitle emoji="🎁">补贴 & 奖励</SectionTitle>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <Field
                                label={
                                    isProfitManagementBossOnly(period.year_month)
                                        ? '利润管理(由老板填写)'
                                        : '利润管理'
                                }
                            >
                                {isProfitManagementBossOnly(period.year_month) ? (
                                    <input
                                        type="text"
                                        value="由老板填写"
                                        disabled
                                        className={`${fieldCls} font-num bg-mist-gray/60 cursor-not-allowed text-muted text-right`}
                                    />
                                ) : (
                                    <Num value={profitManagement} onChange={setProfitManagement} step="1" />
                                )}
                            </Field>
                            <Field label="奖励">
                                <Num value={reward} onChange={setReward} step="1" />
                            </Field>
                            <Field label="工龄补贴">
                                <Num value={seniorityBonus} onChange={setSeniorityBonus} step="1" />
                            </Field>
                            <Field label="社保补贴">
                                <Num value={socialSecuritySubsidy} onChange={setSocialSecuritySubsidy} step="1" />
                            </Field>
                            <Field label="住房补贴">
                                <Num value={housingSubsidy} onChange={setHousingSubsidy} step="1" />
                            </Field>
                            <Field label="试工工资">
                                <Num value={trialWorkPay} onChange={setTrialWorkPay} step="1" />
                            </Field>
                        </div>

                        <SectionTitle emoji="💸">扣款</SectionTitle>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <Field label="罚款">
                                <Num value={penalty} onChange={setPenalty} step="1" />
                            </Field>
                            <Field label="住宿水电费">
                                <Num value={utilityFee} onChange={setUtilityFee} step="0.01" />
                            </Field>
                        </div>

                        <SectionTitle emoji="📝">备注</SectionTitle>
                        <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows={2}
                            className={`${fieldCls} w-full`}
                            placeholder="给老板的话(可选)"
                        />
                    </div>

                    {/* === 右:实时结果 === */}
                    <div>
                        <div className="bg-white rounded-bubble shadow-leaf p-6 sticky top-4">
                            <h3 className="text-sm font-semibold text-brand-ink mb-4">
                                💡 实时计算
                            </h3>
                            <ResultRow
                                label="出勤工资"
                                value={fmtMoney(result.attendancePay)}
                            />
                            <ResultRow
                                label="全勤奖"
                                value={fmtMoney(result.fullAttendanceBonusPay)}
                            />
                            <ResultRow
                                label="加班工资"
                                value={fmtMoney(result.overtimePay)}
                            />
                            <ResultRow
                                label="节日补贴"
                                value={fmtMoney(result.holidayPay)}
                            />
                            <div className="border-t border-line my-3" />
                            <ResultRow
                                label="应付工资"
                                value={fmtMoney(result.totalPayable)}
                                big
                            />
                            <ResultRow
                                label="减水电费"
                                value={`- ${fmtMoney(utilityFee)}`}
                                sub
                            />
                            <div className="border-t border-line my-3" />
                            <ResultRow
                                label="实发工资"
                                value={fmtMoney(result.netPay)}
                                big
                                accent
                            />

                            {err && (
                                <div className="mt-4 bg-strawberry/20 text-red-700 text-xs rounded-soft p-3 animate-wiggle">
                                    {err}
                                </div>
                            )}

                            <div className="mt-6 space-y-2">
                                <button
                                    onClick={handleAdd}
                                    disabled={saving}
                                    className="w-full bg-brand hover:bg-brand-deep text-white font-medium py-3 rounded-soft shadow-leaf transition disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {saving ? '小奶茶正在保存...' : '添加员工 🌱'}
                                </button>
                                <Link
                                    href={`/entries?month=${period.year_month}`}
                                    className="block text-center w-full bg-white border border-line hover:bg-brand-mist text-muted font-medium py-2.5 rounded-soft transition text-sm"
                                >
                                    返回名册
                                </Link>
                            </div>
                            <p className="text-xs text-muted mt-3 text-center">
                                先把所有员工加完,再回名册一键提交给老板
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}

// ============================================================
// 小组件
// ============================================================
const fieldCls =
    'w-full px-3 py-2 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition bg-white text-sm';

function SectionTitle({
    children,
    emoji,
}: {
    children: React.ReactNode;
    emoji?: string;
}) {
    return (
        <h3 className="text-sm font-semibold text-brand-ink flex items-center gap-1.5 border-b border-line pb-2">
            {emoji && <span>{emoji}</span>}
            {children}
        </h3>
    );
}

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <label className="block">
            <span className="block text-xs text-muted mb-1">{label}</span>
            {children}
        </label>
    );
}

function Num({
    value,
    onChange,
    step,
}: {
    value: number;
    onChange: (v: number) => void;
    step?: string;
}) {
    return (
        <input
            type="number"
            inputMode="decimal"
            step={step ?? '1'}
            value={value}
            onChange={(e) => {
                const v = e.target.value;
                onChange(v === '' ? 0 : Number(v));
            }}
            onFocus={(e) => e.target.select()}
            className={`${fieldCls} font-num`}
        />
    );
}

function ResultRow({
    label,
    value,
    big,
    sub,
    accent,
}: {
    label: string;
    value: string;
    big?: boolean;
    sub?: boolean;
    accent?: boolean;
}) {
    if (sub) {
        return (
            <div className="flex justify-between items-baseline py-0.5 text-muted text-xs">
                <span>{label}</span>
                <span className="font-num">{value}</span>
            </div>
        );
    }
    return (
        <div className="flex justify-between items-baseline py-1">
            <span
                className={
                    big
                        ? 'text-sm text-brand-ink font-medium'
                        : 'text-xs text-muted'
                }
            >
                {label}
            </span>
            <span
                className={`font-num ${
                    big
                        ? accent
                            ? 'text-2xl font-bold text-brand-deep animate-count-up'
                            : 'text-xl font-bold text-brand-ink'
                        : 'text-sm font-medium text-brand-ink'
                }`}
            >
                {value}
            </span>
        </div>
    );
}
