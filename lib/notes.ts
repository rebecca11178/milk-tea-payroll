/**
 * 备注(notes)处理工具
 * 用 notes 字段同时存:
 *   1. 店长原本的备注
 *   2. 老板编辑时自动追加的修改记录(带时间戳 + diff)
 *
 * 标记格式:
 *   [YYYY-MM-DD HH:MM 老板 {name} 修改] 字段A: 旧 → 新 · 字段B: 旧 → 新
 */

// 字段名 → 中文标签
const FIELD_LABELS: Record<string, string> = {
    employee_name: '姓名',
    position: '岗位',
    actual_attendance: '实际出勤',
    base_salary: '基础工资',
    overtime_hours: '加班小时',
    extra_attendance_pay: '多出勤工资',
    holiday_days: '节日天数',
    night_shift_bonus: '夜班补贴',
    profit_management: '利润管理',
    reward: '奖励',
    seniority_bonus: '工龄补贴',
    social_security_subsidy: '社保补贴',
    housing_subsidy: '住房补贴',
    trial_work_pay: '试工工资',
    penalty: '罚款',
    utility_fee: '水电费',
};

export type FieldDiff = {
    field: string;
    label: string;
    oldVal: string;
    newVal: string;
};

function fmt(v: unknown): string {
    if (v === null || v === undefined || v === '') return '0';
    if (typeof v === 'number') {
        return Number.isInteger(v) ? String(v) : v.toFixed(2);
    }
    const s = String(v);
    // 数字字符串保留 2 位小数(可选)
    const asNum = Number(s);
    if (!Number.isNaN(asNum) && /\./.test(s)) {
        return asNum.toFixed(2);
    }
    return s;
}

/** 算两组字段值的差异 */
export function computeDiff(
    before: Record<string, unknown>,
    after: Record<string, unknown>,
): FieldDiff[] {
    const out: FieldDiff[] = [];
    for (const [field, label] of Object.entries(FIELD_LABELS)) {
        const a = before[field];
        const b = after[field];
        // 数字按 0.001 容差比较
        if (
            (typeof a === 'number' || (typeof a === 'string' && !Number.isNaN(Number(a)))) &&
            (typeof b === 'number' || (typeof b === 'string' && !Number.isNaN(Number(b))))
        ) {
            const na = Number(a ?? 0);
            const nb = Number(b ?? 0);
            if (Math.abs(na - nb) > 0.001) {
                out.push({ field, label, oldVal: fmt(na), newVal: fmt(nb) });
            }
        } else if ((a ?? '') !== (b ?? '')) {
            out.push({ field, label, oldVal: fmt(a), newVal: fmt(b) });
        }
    }
    return out;
}

function pad(n: number): string {
    return String(n).padStart(2, '0');
}
function formatTs(d: Date): string {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 生成一行老板修改标记,无 diff 则返回 null */
export function formatBossEditMarker(
    diff: FieldDiff[],
    bossName: string,
    when: Date = new Date(),
): string | null {
    if (diff.length === 0) return null;
    const ts = formatTs(when);
    const changes = diff.map((d) => `${d.label}: ${d.oldVal} → ${d.newVal}`).join(' · ');
    return `[${ts} 老板 ${bossName} 修改] ${changes}`;
}

/** 拼装最终 notes:店长备注 + 老板标记 */
export function joinNotes(
    bossOrManagerInput: string | null | undefined,
    bossEditMarker: string | null,
): string | null {
    const parts: string[] = [];
    const cur = (bossOrManagerInput ?? '').trim();
    if (cur) parts.push(cur);
    if (bossEditMarker) parts.push(bossEditMarker);
    return parts.length > 0 ? parts.join('\n\n') : null;
}

/** 判断 notes 里是否有老板修改记录 */
export function hasBossEdit(notes: string | null | undefined): boolean {
    if (!notes) return false;
    return /\[.+? 老板 .+? 修改\]/.test(notes);
}

/** 提取所有老板修改记录,按时间倒序 */
export type BossEdit = {
    ts: string;
    bossName: string;
    changes: string;
};

export function extractBossEdits(notes: string | null | undefined): BossEdit[] {
    if (!notes) return [];
    const re = /\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) 老板 (.+?) 修改\] ([^\n[]+)/g;
    const out: BossEdit[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(notes)) !== null) {
        out.push({ ts: m[1], bossName: m[2], changes: m[3].trim() });
    }
    return out.reverse();
}

/** 提取店长原始备注(去掉所有老板修改标记) */
export function extractPlainNotes(notes: string | null | undefined): string {
    if (!notes) return '';
    return notes
        .replace(/\[\d{4}-\d{2}-\d{2} \d{2}:\d{2} 老板 .+? 修改\][^\n[]*/g, '')
        .trim();
}
