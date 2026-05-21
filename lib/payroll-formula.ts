/**
 * 工资计算公式 — 前后端共用
 *
 * 这是唯一的计算源头:
 *   - 前端实时显示用它算(店长输入时看到应付/实发)
 *   - 后端写库前再算一遍,以服务端结果为准
 *   - 改公式只改这一处,两边自动同步
 *
 * 公式来源:月度工资表-模板.xlsx 的 Excel 公式翻译
 */

// ============================================================
// 类型定义
// ============================================================
export type Position =
    | '店长' | '副店长' | '储备' | '值班管理'
    | '高级' | '中级' | '初级' | '实习' | '试工';

export const ALL_POSITIONS: Position[] = [
    '店长', '副店长', '储备', '值班管理',
    '高级', '中级', '初级', '实习', '试工',
];

export interface PayrollInput {
    // 岗位与基础
    position: Position;
    standardAttendance: number;    // 应出勤(26 / 27)
    actualAttendance: number;      // 实际出勤
    baseSalary: number;            // 基础工资

    // 各项手填收入
    overtimeHours: number;         // 加班小时
    extraAttendancePay: number;    // 多出勤工资(手填)
    holidayDays: number;           // 节日天数
    nightShiftBonus: number;       // 夜班/通宵补贴
    profitManagement: number;      // 利润管理
    reward: number;                // 奖励
    seniorityBonus: number;        // 工龄补贴
    socialSecuritySubsidy: number; // 社保补贴
    housingSubsidy: number;        // 住房补贴
    trialWorkPay: number;          // 试工工资(只用在试工岗位)
    penalty: number;               // 罚款
    utilityFee: number;            // 住宿水电费

    // 全店参数
    overtimeRate: number;          // 加班单价(默认 17)
    fullAttendanceBonus: number;   // 全勤奖金额(默认 300)
    giveFullAttendanceBonus: boolean; // 店长手动选:这个员工是否给全勤奖
}

export interface PayrollResult {
    attendancePay: number;             // 出勤工资
    fullAttendanceBonusPay: number;    // 全勤奖
    overtimePay: number;               // 加班工资
    holidayPay: number;                // 节日补贴
    totalPayable: number;              // 应付工资
    netPay: number;                    // 实发工资
}

// ============================================================
// 工具函数
// ============================================================
/** 把 null/undefined/NaN 当成 0 */
const n = (v: number | null | undefined): number => {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
};

/** 保留两位小数,标准四舍五入 */
const round2 = (v: number): number => Math.round(v * 100) / 100;

// ============================================================
// 主公式
// ============================================================
/**
 * Excel 公式对照:
 *   出勤工资  = IF(实际 >= 应, 基础, 基础 * 实际 / 应)
 *   全勤奖    = IF(实际 >= 应, 300, 0)
 *   加班工资  = 加班小时 * 17
 *   节日补贴  = 基础 / 应 * 节日天数
 *   应付工资  = 出勤 + 全勤 + 加班 + 多出勤 + 节日 + 夜班
 *             + 利润管理 + 奖励 + 工龄 + 社保 + 住房 + 试工 - 罚款
 *   实发工资  = 应付 - 水电费
 */
export function computePayroll(input: PayrollInput): PayrollResult {
    const standard = n(input.standardAttendance);
    const actual = n(input.actualAttendance);
    const base = n(input.baseSalary);

    // 1. 出勤工资:满勤封顶基础工资,不满勤按比例
    let attendancePay = 0;
    if (standard > 0) {
        attendancePay = actual >= standard ? base : (base * actual) / standard;
    }

    // 2. 全勤奖:店长手动决定(不再按 actual >= standard 自动判断)
    const fullAttendanceBonusPay = input.giveFullAttendanceBonus
        ? n(input.fullAttendanceBonus)
        : 0;

    // 3. 加班工资 = 小时 × 单价
    const overtimePay = n(input.overtimeHours) * n(input.overtimeRate);

    // 4. 节日补贴 = 基础 / 应 × 节日天数
    const holidayPay =
        standard > 0 ? (base / standard) * n(input.holidayDays) : 0;

    // 5. 应付工资 = 各项相加 - 罚款
    const totalPayable =
        attendancePay +
        fullAttendanceBonusPay +
        overtimePay +
        n(input.extraAttendancePay) +
        holidayPay +
        n(input.nightShiftBonus) +
        n(input.profitManagement) +
        n(input.reward) +
        n(input.seniorityBonus) +
        n(input.socialSecuritySubsidy) +
        n(input.housingSubsidy) +
        n(input.trialWorkPay) -
        n(input.penalty);

    // 6. 实发工资 = 应付 - 水电
    const netPay = totalPayable - n(input.utilityFee);

    return {
        attendancePay: round2(attendancePay),
        fullAttendanceBonusPay: round2(fullAttendanceBonusPay),
        overtimePay: round2(overtimePay),
        holidayPay: round2(holidayPay),
        totalPayable: round2(totalPayable),
        netPay: round2(netPay),
    };
}

// ============================================================
// 试工岗位辅助
// ============================================================
/**
 * 试工岗位的填法约定:
 *   - base_salary / actual_attendance / overtime_hours 留空(或0)
 *   - 整笔金额填到 trial_work_pay 字段
 *   - 公式自动适用 — 其他项算出来都是 0,trial_work_pay 直接加进应付
 *   - 如果试工有加班,也合并到 trial_work_pay 里手填,不走 17/小时
 */
export function isTrialPosition(p: Position): boolean {
    return p === '试工';
}

// ============================================================
// 防篡改校验:服务端用同一份公式重算,对比客户端给的值
// ============================================================
export interface VerifyResult {
    ok: boolean;
    serverResult: PayrollResult;
    mismatches: string[];
}

export function verifyClientResult(
    input: PayrollInput,
    clientResult: PayrollResult,
    tolerance = 0.01
): VerifyResult {
    const serverResult = computePayroll(input);
    const mismatches: string[] = [];

    (Object.keys(serverResult) as (keyof PayrollResult)[]).forEach((k) => {
        if (Math.abs(serverResult[k] - clientResult[k]) > tolerance) {
            mismatches.push(
                `${k}: 客户端=${clientResult[k]} 服务端=${serverResult[k]}`
            );
        }
    });

    return { ok: mismatches.length === 0, serverResult, mismatches };
}

// ============================================================
// 输入合法性校验(给前端/后端用)
// ============================================================
export function validatePayrollInput(input: Partial<PayrollInput>): string[] {
    const errors: string[] = [];

    if (!input.position) errors.push('岗位必填');
    if (!input.standardAttendance || ![26, 27].includes(input.standardAttendance))
        errors.push('应出勤必须是 26 或 27');

    if (input.position !== '试工') {
        if (n(input.actualAttendance) < 0 || n(input.actualAttendance) > n(input.standardAttendance) + 5)
            errors.push('实际出勤不合理');
        if (n(input.baseSalary) < 0) errors.push('基础工资不能为负');
    }

    const negatives: [keyof PayrollInput, string][] = [
        ['overtimeHours', '加班小时'],
        ['holidayDays', '节日天数'],
        ['penalty', '罚款'],
        ['utilityFee', '水电费'],
    ];
    negatives.forEach(([k, label]) => {
        if (n(input[k] as number) < 0) errors.push(`${label}不能为负`);
    });

    return errors;
}
