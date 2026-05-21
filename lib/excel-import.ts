/**
 * 月度工资表 Excel 上传 — 解析模块
 *
 * 设计原则:
 *   1. 以 Excel 值为准(店长拍板)
 *   2. 服务端用 lib/payroll-formula 重算,只用来对账
 *   3. 不一致的字段在预览里标红让店长 confirm
 *   4. 公式列(出勤工资/全勤奖/加班工资/节日补贴/应付/实发)读 Excel 的计算后值
 *   5. 输入列空时,可从公式列反推(如 加班工资 → 加班小时)
 *
 * 模板基准:月度工资表-模板.xlsx
 *   3 sheets:使用说明 / 参数设置 / 工资表
 *   工资表:A岗位 B姓名 C应出勤 D实际出勤 E基础工资 F出勤工资* G全勤奖*
 *           H加班小时 I加班工资* J多出勤 K节日天数 L节日补贴* M夜班
 *           N利润管理 O奖励 P工龄 Q社保 R住房 S试工 T罚款
 *           U应付* V水电 W实发* (*=公式列)
 */

import ExcelJS from 'exceljs';
import {
    computePayroll,
    ALL_POSITIONS,
    type Position,
    type PayrollResult,
} from './payroll-formula';

// ============================================================
// 类型
// ============================================================
export type DiffField =
    | 'attendancePay'
    | 'overtimePay'
    | 'holidayPay'
    | 'totalPayable'
    | 'netPay';

export type FieldChoice = 'excel' | 'computed';

export type ParsedRow = {
    rowNum: number; // Excel 行号(给店长定位用)
    employeeName: string;
    position: Position;

    // 输入字段(店长手填的)
    standardAttendance: number;
    actualAttendance: number;
    baseSalary: number;
    giveFullAttendanceBonus: boolean;
    overtimeHours: number;
    extraAttendancePay: number;
    holidayDays: number;
    nightShiftBonus: number;
    profitManagement: number; // upload 时强制 0
    reward: number;
    seniorityBonus: number;
    socialSecuritySubsidy: number;
    housingSubsidy: number;
    trialWorkPay: number;
    penalty: number;
    utilityFee: number;

    // Excel 公式列原值
    excelAttendancePay: number;
    excelFullAttBonusPay: number;
    excelOvertimePay: number;
    excelHolidayPay: number;
    excelTotalPayable: number;
    excelNetPay: number;

    // 服务端重算
    computed: PayrollResult;

    // 不一致的字段
    diffs: Array<{
        field: DiffField;
        excel: number;
        computed: number;
    }>;

    // 行内提示(非阻断)
    warnings: string[];
    // 行内错误(跳过这行)
    errors: string[];
};

export type ParseResult = {
    ok: boolean;
    error?: string;

    // 参数设置 sheet 元数据
    storeName?: string;
    yearMonthRaw?: string;
    yearMonth?: string | null; // "2026-06" 或 null
    overtimeRate?: number;
    fullAttendanceBonus?: number;

    // 用的哪个 sheet,以及其他备选
    sheetUsed?: string;
    otherSheets?: string[];

    rows: ParsedRow[];
};

// ============================================================
// 列定位
// ============================================================
const COLS = {
    position: 1, // A
    name: 2, // B
    standardAttendance: 3, // C
    actualAttendance: 4, // D
    baseSalary: 5, // E
    attendancePay: 6, // F 公式
    fullAttBonus: 7, // G 公式
    overtimeHours: 8, // H
    overtimePay: 9, // I 公式
    extraAttendancePay: 10, // J
    holidayDays: 11, // K
    holidayPay: 12, // L 公式
    nightShiftBonus: 13, // M
    profitManagement: 14, // N (上传时忽略)
    reward: 15, // O
    seniorityBonus: 16, // P
    socialSecuritySubsidy: 17, // Q
    housingSubsidy: 18, // R
    trialWorkPay: 19, // S
    penalty: 20, // T
    totalPayable: 21, // U 公式
    utilityFee: 22, // V
    netPay: 23, // W 公式
};

const INSTR_SHEET_KEYWORDS = ['使用说明', '参数设置', '说明', 'README'];

// ============================================================
// 单元格读取工具
// ============================================================
function getNum(cell: ExcelJS.Cell): number {
    const v = cell.value;
    if (v === null || v === undefined) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
        const n = parseFloat(v);
        return Number.isFinite(n) ? n : 0;
    }
    if (typeof v === 'object') {
        // 公式单元格: { formula: '...', result: 123 }
        if ('result' in v) {
            const r = v.result;
            if (typeof r === 'number') return r;
            if (typeof r === 'string') {
                const n = parseFloat(r);
                return Number.isFinite(n) ? n : 0;
            }
        }
        // 共享公式 / 富文本等
        if ('text' in v) {
            const n = parseFloat(String(v.text));
            return Number.isFinite(n) ? n : 0;
        }
    }
    return 0;
}

function getText(cell: ExcelJS.Cell): string {
    const v = cell.value;
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number') return String(v);
    if (typeof v === 'object') {
        if ('richText' in v && Array.isArray(v.richText)) {
            return v.richText.map((t: { text?: string }) => t.text ?? '').join('').trim();
        }
        if ('result' in v && v.result !== null && v.result !== undefined) {
            return String(v.result).trim();
        }
        if ('text' in v) return String(v.text ?? '').trim();
    }
    return String(v).trim();
}

// ============================================================
// 月份解析: "2026年6月" → "2026-06"
// ============================================================
export function parseChineseYearMonth(s: string): string | null {
    if (!s) return null;
    const m = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
    if (!m) return null;
    const y = m[1];
    const mo = m[2].padStart(2, '0');
    return `${y}-${mo}`;
}

// ============================================================
// 找表头行 (返回 1-indexed 行号,找不到返回 -1)
// ============================================================
function findHeaderRow(ws: ExcelJS.Worksheet): number {
    const maxScan = Math.min(15, ws.rowCount || 15);
    for (let r = 1; r <= maxScan; r++) {
        const row = ws.getRow(r);
        const a = getText(row.getCell(1));
        const b = getText(row.getCell(2));
        const c = getText(row.getCell(3));
        if (a === '岗位' && b === '姓名' && c.includes('应出勤')) {
            return r;
        }
    }
    return -1;
}

// ============================================================
// 读 参数设置 sheet
// ============================================================
function readParamsSheet(ws: ExcelJS.Worksheet): {
    storeName: string;
    yearMonthRaw: string;
    yearMonth: string | null;
    overtimeRate: number;
    fullAttendanceBonus: number;
} {
    return {
        storeName: getText(ws.getCell('B4')),
        yearMonthRaw: getText(ws.getCell('B5')),
        yearMonth: parseChineseYearMonth(getText(ws.getCell('B5'))),
        overtimeRate: getNum(ws.getCell('B6')),
        fullAttendanceBonus: getNum(ws.getCell('B7')),
    };
}

// ============================================================
// 多 sheet 选择:按 targetPeriod 模糊匹配 sheet 名
// ============================================================
function matchSheetForPeriod(
    sheets: ExcelJS.Worksheet[],
    targetPeriod?: string,
): ExcelJS.Worksheet {
    if (sheets.length === 1) return sheets[0];
    if (!targetPeriod) return sheets[0];

    const [year, month] = targetPeriod.split('-');
    const monthNum = parseInt(month, 10);
    const candidates = [
        `${year}年${monthNum}月`,
        `${year}年${month}月`,
        `${year}-${month}`,
        `${year}.${monthNum}`,
        `${monthNum}月`,
    ];

    for (const ws of sheets) {
        for (const c of candidates) {
            if (ws.name.includes(c)) return ws;
        }
    }
    return sheets[0];
}

// ============================================================
// 主入口
// ============================================================
export async function parsePayrollExcel(
    buffer: Buffer | ArrayBuffer,
    options: {
        targetPeriod?: string; // 比如 "2026-05"
        storeOvertimeRate: number;
        storeFullAttendanceBonus: number;
    },
): Promise<ParseResult> {
    const wb = new ExcelJS.Workbook();
    try {
        // ExcelJS 接受 ArrayBuffer / Buffer / Uint8Array,做个类型擦除
        const buf =
            buffer instanceof ArrayBuffer ? Buffer.from(buffer) : buffer;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await wb.xlsx.load(buf as any);
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        return { ok: false, error: `读取 Excel 失败: ${msg}`, rows: [] };
    }

    // 1. 找 参数设置 sheet
    const paramsSheet = wb.worksheets.find((ws) =>
        ws.name.includes('参数设置') || ws.name.includes('参数'),
    );
    const params = paramsSheet ? readParamsSheet(paramsSheet) : undefined;

    // 2. 找候选 工资表 sheet (跳过说明类)
    const candidateSheets = wb.worksheets.filter((ws) => {
        if (INSTR_SHEET_KEYWORDS.some((k) => ws.name.includes(k))) return false;
        return findHeaderRow(ws) > 0;
    });

    if (candidateSheets.length === 0) {
        return {
            ok: false,
            error:
                '没有找到符合格式的工资表 sheet。请确认表头第一行包含「岗位 | 姓名 | 应出勤」。',
            rows: [],
            storeName: params?.storeName,
            yearMonthRaw: params?.yearMonthRaw,
            yearMonth: params?.yearMonth ?? null,
        };
    }

    // 3. 选 sheet
    const sheet = matchSheetForPeriod(candidateSheets, options.targetPeriod);
    const otherSheets = candidateSheets
        .filter((s) => s !== sheet)
        .map((s) => s.name);

    // 4. 解析行
    const headerRow = findHeaderRow(sheet);
    const rows: ParsedRow[] = [];
    const lastRow = Math.max(sheet.rowCount + 5, headerRow + 50);

    for (let r = headerRow + 1; r <= lastRow; r++) {
        const row = sheet.getRow(r);
        const a = getText(row.getCell(COLS.position));
        const b = getText(row.getCell(COLS.name));

        // 合计行结束
        if (a === '合计' || b === '合计') break;
        // 没填姓名的行跳过
        if (!b) continue;

        const parsed = parseDataRow(row, r, options);
        rows.push(parsed);
    }

    return {
        ok: true,
        storeName: params?.storeName,
        yearMonthRaw: params?.yearMonthRaw,
        yearMonth: params?.yearMonth ?? null,
        overtimeRate: params?.overtimeRate,
        fullAttendanceBonus: params?.fullAttendanceBonus,
        sheetUsed: sheet.name,
        otherSheets,
        rows,
    };
}

// ============================================================
// 单行解析
// ============================================================
function parseDataRow(
    row: ExcelJS.Row,
    rowNum: number,
    options: { storeOvertimeRate: number; storeFullAttendanceBonus: number },
): ParsedRow {
    const warnings: string[] = [];
    const errors: string[] = [];

    const employeeName = getText(row.getCell(COLS.name));
    const positionRaw = getText(row.getCell(COLS.position));
    const position = positionRaw as Position;

    if (!ALL_POSITIONS.includes(position)) {
        errors.push(
            `岗位「${positionRaw}」不在系统枚举里(应为:${ALL_POSITIONS.join('/')})`,
        );
    }

    const standardAttendance = getNum(row.getCell(COLS.standardAttendance));
    const actualAttendance = getNum(row.getCell(COLS.actualAttendance));
    const baseSalary = getNum(row.getCell(COLS.baseSalary));

    let overtimeHours = getNum(row.getCell(COLS.overtimeHours));
    let holidayDays = getNum(row.getCell(COLS.holidayDays));

    // Excel 公式列原值
    const excelAttendancePay = getNum(row.getCell(COLS.attendancePay));
    const excelFullAttBonusPay = getNum(row.getCell(COLS.fullAttBonus));
    const excelOvertimePay = getNum(row.getCell(COLS.overtimePay));
    const excelHolidayPay = getNum(row.getCell(COLS.holidayPay));
    const excelTotalPayable = getNum(row.getCell(COLS.totalPayable));
    const excelNetPay = getNum(row.getCell(COLS.netPay));

    // 反推:加班小时空 → 从加班工资反推
    const rate = options.storeOvertimeRate;
    if (!overtimeHours && excelOvertimePay > 0 && rate > 0) {
        if (Math.abs(excelOvertimePay % rate) < 0.001) {
            overtimeHours = excelOvertimePay / rate;
        } else {
            warnings.push(
                `加班工资 ¥${excelOvertimePay} 不能被 ¥${rate}/h 整除,无法反推加班小时,需手动填写`,
            );
        }
    }

    // 反推:节日天数空 → 从节日补贴反推 (基础工资/应出勤 = 日薪, 节日补贴/日薪 = 天数)
    if (!holidayDays && excelHolidayPay > 0 && standardAttendance > 0 && baseSalary > 0) {
        const dailyRate = baseSalary / standardAttendance;
        if (dailyRate > 0) {
            const derived = excelHolidayPay / dailyRate;
            const rounded = Math.round(derived * 2) / 2; // 允许 0.5 步
            if (Math.abs(derived - rounded) < 0.01) {
                holidayDays = rounded;
            } else {
                warnings.push(
                    `节日补贴 ¥${excelHolidayPay.toFixed(2)} 不能整除日薪 ¥${dailyRate.toFixed(2)},无法反推节日天数,需手动填写`,
                );
            }
        }
    }

    // 全勤奖判断:Excel G > 0 → 给
    const giveFullAttendanceBonus = excelFullAttBonusPay > 0;

    // 全勤奖金额跟门店标准不一致?
    if (
        giveFullAttendanceBonus &&
        Math.abs(excelFullAttBonusPay - options.storeFullAttendanceBonus) > 0.01
    ) {
        warnings.push(
            `Excel 全勤奖金额 ¥${excelFullAttBonusPay},门店标准 ¥${options.storeFullAttendanceBonus},将按门店标准发放`,
        );
    }

    // 加班 H 和 I 都填了但不匹配
    const filledH = getNum(row.getCell(COLS.overtimeHours));
    if (
        filledH > 0 &&
        excelOvertimePay > 0 &&
        rate > 0 &&
        Math.abs(filledH * rate - excelOvertimePay) > 0.01
    ) {
        warnings.push(
            `Excel 加班 ${filledH}h × ¥${rate}/h = ¥${(filledH * rate).toFixed(2)},但加班工资填 ¥${excelOvertimePay},不匹配请核对`,
        );
    }

    // 其他输入列
    const extraAttendancePay = getNum(row.getCell(COLS.extraAttendancePay));
    const nightShiftBonus = getNum(row.getCell(COLS.nightShiftBonus));
    const reward = getNum(row.getCell(COLS.reward));
    const seniorityBonus = getNum(row.getCell(COLS.seniorityBonus));
    const socialSecuritySubsidy = getNum(row.getCell(COLS.socialSecuritySubsidy));
    const housingSubsidy = getNum(row.getCell(COLS.housingSubsidy));
    const trialWorkPay = getNum(row.getCell(COLS.trialWorkPay));
    const penalty = getNum(row.getCell(COLS.penalty));
    const utilityFee = getNum(row.getCell(COLS.utilityFee));

    // 利润管理上传时强制 0(店长不能填)
    const profitManagement = 0;

    // 服务端重算
    const computed = computePayroll({
        position: (ALL_POSITIONS.includes(position) ? position : '初级') as Position,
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
        overtimeRate: options.storeOvertimeRate,
        fullAttendanceBonus: options.storeFullAttendanceBonus,
        giveFullAttendanceBonus,
    });

    // 对账 diff (only flag if Excel has a value)
    const tol = 0.01;
    const diffs: ParsedRow['diffs'] = [];
    if (excelAttendancePay > 0 && Math.abs(excelAttendancePay - computed.attendancePay) > tol) {
        diffs.push({ field: 'attendancePay', excel: excelAttendancePay, computed: computed.attendancePay });
    }
    if (excelOvertimePay > 0 && Math.abs(excelOvertimePay - computed.overtimePay) > tol) {
        diffs.push({ field: 'overtimePay', excel: excelOvertimePay, computed: computed.overtimePay });
    }
    if (excelHolidayPay > 0 && Math.abs(excelHolidayPay - computed.holidayPay) > tol) {
        diffs.push({ field: 'holidayPay', excel: excelHolidayPay, computed: computed.holidayPay });
    }
    if (excelTotalPayable > 0 && Math.abs(excelTotalPayable - computed.totalPayable) > tol) {
        diffs.push({ field: 'totalPayable', excel: excelTotalPayable, computed: computed.totalPayable });
    }
    if (excelNetPay > 0 && Math.abs(excelNetPay - computed.netPay) > tol) {
        diffs.push({ field: 'netPay', excel: excelNetPay, computed: computed.netPay });
    }

    return {
        rowNum,
        employeeName,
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
        excelAttendancePay,
        excelFullAttBonusPay,
        excelOvertimePay,
        excelHolidayPay,
        excelTotalPayable,
        excelNetPay,
        computed,
        diffs,
        warnings,
        errors,
    };
}

// ============================================================
// 给店长导入草稿用的最终行类型(包含 diff 选择)
// ============================================================
export type FinalImportRow = {
    employeeName: string;
    position: Position;
    standardAttendance: number;
    actualAttendance: number;
    baseSalary: number;
    giveFullAttendanceBonus: boolean;
    overtimeHours: number;
    extraAttendancePay: number;
    holidayDays: number;
    nightShiftBonus: number;
    profitManagement: number;
    reward: number;
    seniorityBonus: number;
    socialSecuritySubsidy: number;
    housingSubsidy: number;
    trialWorkPay: number;
    penalty: number;
    utilityFee: number;

    // 最终用的几个公式字段(可能是 Excel 也可能是 server compute)
    attendancePay: number;
    fullAttendanceBonusPay: number;
    overtimePay: number;
    holidayPay: number;
    totalPayable: number;
    netPay: number;

    // 哪些字段用了 Excel 值(写到 notes 里追踪)
    excelOverrides: DiffField[];
};
