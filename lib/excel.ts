/**
 * 单店工资单 Excel 生成
 * 被 /api/export/[period_id]/[store_id] (单店导出)
 * 和 /api/export/[period_id] (整月打包) 共用
 */
import ExcelJS from 'exceljs';
import { extractBossEdits, extractPlainNotes } from './notes';

export type StorePayrollEntry = {
    employee_name: string;
    position: string;
    actual_attendance: number | string | null;
    base_salary: number | string | null;
    overtime_hours: number | string | null;
    extra_attendance_pay: number | string | null;
    holiday_days: number | string | null;
    night_shift_bonus: number | string | null;
    profit_management: number | string | null;
    reward: number | string | null;
    seniority_bonus: number | string | null;
    social_security_subsidy: number | string | null;
    housing_subsidy: number | string | null;
    trial_work_pay: number | string | null;
    penalty: number | string | null;
    utility_fee: number | string | null;
    attendance_pay: number | string | null;
    full_attendance_bonus_pay: number | string | null;
    overtime_pay: number | string | null;
    holiday_pay: number | string | null;
    total_payable: number | string | null;
    net_pay: number | string | null;
    notes: string | null;
};

export type StorePayrollInput = {
    yearMonth: string;
    storeName: string;
    storeFullName: string | null;
    standardAttendance: number;
    overtimeRate: number;
    fullAttendanceBonus: number;
    entries: StorePayrollEntry[];
};

export type StorePayrollOutput = {
    buffer: ArrayBuffer;
    title: string;
    filename: string;
};

export async function buildStorePayrollXlsx(
    input: StorePayrollInput,
): Promise<StorePayrollOutput> {
    const [yearStr, monthStr] = input.yearMonth.split('-');
    const title = `${yearStr}年${monthStr}月 ${input.storeName} 工资单`;
    const filename = `${title}.xlsx`;

    const wb = new ExcelJS.Workbook();
    wb.creator = '暴富奶茶店工资管理系统';
    wb.created = new Date();

    const sheetName = title.slice(0, 31);
    const ws = wb.addWorksheet(sheetName, {
        views: [{ state: 'frozen', ySplit: 3 }],
    });

    // === Row 1: 大标题 ===
    ws.mergeCells('A1:Y1');
    const titleCell = ws.getCell('A1');
    titleCell.value = title;
    titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FF064E3B' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    titleCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFD1FAE5' },
    };
    ws.getRow(1).height = 32;

    // === Row 2: 副信息 ===
    ws.mergeCells('A2:Y2');
    const subCell = ws.getCell('A2');
    subCell.value =
        `${input.storeFullName ?? input.storeName}` +
        ` · 应出勤 ${input.standardAttendance} 天` +
        ` · 加班单价 ¥${input.overtimeRate}/h` +
        ` · 全勤奖 ¥${input.fullAttendanceBonus}` +
        ` · ${input.entries.length} 人 · 导出于 ${new Date().toLocaleString('zh-CN')}`;
    subCell.font = { size: 10, color: { argb: 'FF6B7280' } };
    subCell.alignment = { horizontal: 'center' };
    ws.getRow(2).height = 20;

    // === Row 3: 表头(25 列)===
    const headers = [
        '员工姓名', '岗位',
        '实际出勤', '基础工资',
        '加班小时', '多出勤工资', '节日天数', '夜班补贴',
        '利润管理', '奖励', '工龄补贴', '社保补贴', '住房补贴', '试工工资',
        '罚款', '水电费',
        '出勤工资', '全勤奖', '加班工资', '节日补贴',
        '应发工资', '实发工资',
        '备注', '老板调整', '审核状态',
    ];
    const headerRow = ws.getRow(3);
    headers.forEach((h, i) => {
        const cell = headerRow.getCell(i + 1);
        cell.value = h;
        cell.font = { bold: true, color: { argb: 'FF064E3B' } };
        cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFECFDF5' },
        };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = {
            top:    { style: 'thin', color: { argb: 'FFE5E7EB' } },
            bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            left:   { style: 'thin', color: { argb: 'FFE5E7EB' } },
            right:  { style: 'thin', color: { argb: 'FFE5E7EB' } },
        };
    });
    headerRow.height = 28;

    // === 数据行 ===
    let totalPayable = 0;
    let totalNet = 0;
    let totalBase = 0;
    let totalOvertimeHours = 0;

    for (const e of input.entries) {
        const row = ws.addRow([
            e.employee_name,
            e.position,
            Number(e.actual_attendance ?? 0),
            Number(e.base_salary ?? 0),
            Number(e.overtime_hours ?? 0),
            Number(e.extra_attendance_pay ?? 0),
            Number(e.holiday_days ?? 0),
            Number(e.night_shift_bonus ?? 0),
            Number(e.profit_management ?? 0),
            Number(e.reward ?? 0),
            Number(e.seniority_bonus ?? 0),
            Number(e.social_security_subsidy ?? 0),
            Number(e.housing_subsidy ?? 0),
            Number(e.trial_work_pay ?? 0),
            Number(e.penalty ?? 0),
            Number(e.utility_fee ?? 0),
            Number(e.attendance_pay ?? 0),
            Number(e.full_attendance_bonus_pay ?? 0),
            Number(e.overtime_pay ?? 0),
            Number(e.holiday_pay ?? 0),
            Number(e.total_payable ?? 0),
            Number(e.net_pay ?? 0),
            extractPlainNotes(e.notes),
            extractBossEdits(e.notes)
                .map((ed) => `${ed.ts} ${ed.bossName}: ${ed.changes}`)
                .join('\n'),
            '已通过',
        ]);
        row.alignment = { vertical: 'middle' };
        row.getCell(23).alignment = { wrapText: true, vertical: 'top' };
        row.getCell(24).alignment = { wrapText: true, vertical: 'top' };
        row.getCell(25).font = { color: { argb: 'FF059669' } };

        totalPayable += Number(e.total_payable ?? 0);
        totalNet += Number(e.net_pay ?? 0);
        totalBase += Number(e.base_salary ?? 0);
        totalOvertimeHours += Number(e.overtime_hours ?? 0);
    }

    // === 合计行 ===
    const totalRow = ws.addRow([
        `合计 (${input.entries.length} 人)`,
        '', '',
        totalBase, totalOvertimeHours,
        '', '', '',
        '', '', '', '', '', '',
        '', '',
        '', '', '', '',
        totalPayable, totalNet,
        '', '', '',
    ]);
    totalRow.font = { bold: true };
    totalRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFAFAF7' },
    };
    totalRow.height = 24;
    totalRow.getCell(21).font = { bold: true, size: 12, color: { argb: 'FF064E3B' } };
    totalRow.getCell(22).font = { bold: true, size: 12, color: { argb: 'FF059669' } };

    // 列宽 + 数字格式
    const widths = [12, 8, 8, 10, 8, 10, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 10, 9, 10, 10, 12, 12, 25, 35, 10];
    widths.forEach((w, i) => {
        ws.getColumn(i + 1).width = w;
    });
    for (let c = 3; c <= 22; c++) {
        ws.getColumn(c).numFmt = '#,##0.00';
        ws.getColumn(c).alignment = { horizontal: 'right', vertical: 'middle' };
    }

    const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    return { buffer, title, filename };
}
