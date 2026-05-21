'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    parseUploadedExcelAction,
    importExcelRowsAction,
} from '../actions';
import type {
    DiffField,
    FinalImportRow,
    ParsedRow,
    ParseResult,
} from '@/lib/excel-import';

const fmtMoney = (v: number) =>
    `¥${Number(v ?? 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const FIELD_ZH: Record<DiffField, string> = {
    attendancePay: '出勤工资',
    overtimePay: '加班工资',
    holidayPay: '节日补贴',
    totalPayable: '应付工资',
    netPay: '实发工资',
};

type RowChoices = Record<DiffField, 'excel' | 'computed'>; // 每行的字段选择

// 宽松匹配:trim + 大小写不敏感 + 子串包含双向
function looseStoreMatch(a: string | undefined, b: string | undefined): boolean {
    if (!a || !b) return true; // 任一为空就不算错
    const na = a.trim().toLowerCase();
    const nb = b.trim().toLowerCase();
    if (!na || !nb) return true;
    if (na === nb) return true;
    return na.includes(nb) || nb.includes(na);
}

export function UploadClient({
    periodId,
    periodYearMonth,
    storeName,
    overtimeRate,
    fullAttendanceBonus,
    existingDraftCount,
}: {
    periodId: string;
    periodYearMonth: string;
    storeName: string;
    overtimeRate: number;
    fullAttendanceBonus: number;
    existingDraftCount: number;
}) {
    const router = useRouter();
    const [file, setFile] = useState<File | null>(null);
    const [parsing, startParsing] = useTransition();
    const [importing, startImporting] = useTransition();
    const [result, setResult] = useState<ParseResult | null>(null);
    // 每行的 diff 选择(默认全用 Excel)
    const [choicesByRow, setChoicesByRow] = useState<Map<number, RowChoices>>(
        new Map(),
    );
    const [error, setError] = useState('');

    function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const f = e.target.files?.[0];
        if (f) {
            if (f.size > 5 * 1024 * 1024) {
                setError('文件超过 5MB,请检查');
                return;
            }
            setFile(f);
            setResult(null);
            setError('');
        }
    }

    function handleParse() {
        if (!file) {
            setError('请先选文件');
            return;
        }
        setError('');
        setResult(null);

        const fd = new FormData();
        fd.set('file', file);
        fd.set('period_id', periodId);

        startParsing(async () => {
            try {
                const res = await parseUploadedExcelAction(fd);
                setResult(res);
                if (res.ok) {
                    // 初始化每行的 diff 选择:默认全用 Excel
                    const m = new Map<number, RowChoices>();
                    res.rows.forEach((row) => {
                        if (row.diffs.length > 0) {
                            const c: RowChoices = {
                                attendancePay: 'excel',
                                overtimePay: 'excel',
                                holidayPay: 'excel',
                                totalPayable: 'excel',
                                netPay: 'excel',
                            };
                            m.set(row.rowNum, c);
                        }
                    });
                    setChoicesByRow(m);
                }
            } catch (e) {
                setError(`解析失败: ${e instanceof Error ? e.message : String(e)}`);
            }
        });
    }

    function setChoice(
        rowNum: number,
        field: DiffField,
        choice: 'excel' | 'computed',
    ) {
        setChoicesByRow((prev) => {
            const next = new Map(prev);
            const cur = next.get(rowNum) ?? {
                attendancePay: 'excel',
                overtimePay: 'excel',
                holidayPay: 'excel',
                totalPayable: 'excel',
                netPay: 'excel',
            };
            next.set(rowNum, { ...cur, [field]: choice });
            return next;
        });
    }

    function buildFinalRows(): FinalImportRow[] {
        if (!result?.rows) return [];
        return result.rows
            .filter((r) => r.errors.length === 0) // 跳过有 fatal error 的行
            .map((r) => {
                const choices = choicesByRow.get(r.rowNum);
                const overrides: DiffField[] = [];

                // 默认全部用 server 算的值
                let attendancePay = r.computed.attendancePay;
                let overtimePay = r.computed.overtimePay;
                let holidayPay = r.computed.holidayPay;
                let totalPayable = r.computed.totalPayable;
                let netPay = r.computed.netPay;
                const fullAttendanceBonusPay = r.computed.fullAttendanceBonusPay;

                // 对于有 diff 的字段,看店长选了什么
                for (const d of r.diffs) {
                    const pick = choices?.[d.field] ?? 'excel';
                    if (pick === 'excel') {
                        overrides.push(d.field);
                        if (d.field === 'attendancePay') attendancePay = d.excel;
                        if (d.field === 'overtimePay') overtimePay = d.excel;
                        if (d.field === 'holidayPay') holidayPay = d.excel;
                        if (d.field === 'totalPayable') totalPayable = d.excel;
                        if (d.field === 'netPay') netPay = d.excel;
                    }
                }

                return {
                    employeeName: r.employeeName,
                    position: r.position,
                    standardAttendance: r.standardAttendance,
                    actualAttendance: r.actualAttendance,
                    baseSalary: r.baseSalary,
                    giveFullAttendanceBonus: r.giveFullAttendanceBonus,
                    overtimeHours: r.overtimeHours,
                    extraAttendancePay: r.extraAttendancePay,
                    holidayDays: r.holidayDays,
                    nightShiftBonus: r.nightShiftBonus,
                    profitManagement: r.profitManagement,
                    reward: r.reward,
                    seniorityBonus: r.seniorityBonus,
                    socialSecuritySubsidy: r.socialSecuritySubsidy,
                    housingSubsidy: r.housingSubsidy,
                    trialWorkPay: r.trialWorkPay,
                    penalty: r.penalty,
                    utilityFee: r.utilityFee,
                    attendancePay,
                    fullAttendanceBonusPay,
                    overtimePay,
                    holidayPay,
                    totalPayable,
                    netPay,
                    excelOverrides: overrides,
                };
            });
    }

    function handleImport() {
        if (!result?.ok) return;
        const finalRows = buildFinalRows();
        if (finalRows.length === 0) {
            setError('没有可导入的有效行');
            return;
        }
        const validCount = result.rows.filter((r) => r.errors.length === 0).length;
        const skipCount = result.rows.length - validCount;
        const skipNote = skipCount > 0 ? `(跳过 ${skipCount} 行错误)` : '';
        const mergeNote =
            existingDraftCount > 0
                ? `\n\n本月已有 ${existingDraftCount} 名员工草稿,这 ${validCount} 名会追加进去(总共 ${existingDraftCount + validCount} 名)。`
                : '';
        const msg = `确认导入 ${validCount} 名员工?${skipNote}${mergeNote}`;
        if (!confirm(msg)) return;

        setError('');
        startImporting(async () => {
            try {
                const res = await importExcelRowsAction({
                    periodId,
                    rows: finalRows,
                });
                if (res.error) {
                    setError(res.error);
                    return;
                }
                router.push(
                    `/entries?month=${periodYearMonth}&saved=` +
                        encodeURIComponent(
                            `已从 Excel 导入 ${res.imported} 名员工草稿 ✨`,
                        ),
                );
                router.refresh();
            } catch (e) {
                setError(`导入失败: ${e instanceof Error ? e.message : String(e)}`);
            }
        });
    }

    // ===========================================================
    // 渲染
    // ===========================================================
    const validRowCount =
        result?.rows.filter((r) => r.errors.length === 0).length ?? 0;
    const errorRowCount =
        result?.rows.filter((r) => r.errors.length > 0).length ?? 0;
    const diffRowCount =
        result?.rows.filter((r) => r.diffs.length > 0).length ?? 0;

    return (
        <div className="space-y-6">
            {/* 上传卡 */}
            <div className="bg-white rounded-bubble shadow-leaf p-6">
                <h2 className="text-lg font-semibold text-brand-ink mb-3">
                    第 1 步 · 选择 Excel 文件
                </h2>
                <div className="border-2 border-dashed border-brand-bud rounded-bubble p-6 text-center hover:border-brand transition bg-brand-mist/30">
                    <input
                        type="file"
                        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        onChange={handleFileChange}
                        className="block mx-auto text-sm"
                    />
                    {file && (
                        <p className="text-xs text-brand-deep mt-3">
                            ✓ 已选 <b>{file.name}</b> · {(file.size / 1024).toFixed(1)} KB
                        </p>
                    )}
                </div>

                <div className="mt-4 flex items-center gap-3 flex-wrap">
                    <button
                        type="button"
                        onClick={handleParse}
                        disabled={!file || parsing}
                        className="bg-brand hover:bg-brand-deep text-white font-medium px-5 py-2.5 rounded-soft shadow-leaf transition disabled:opacity-50"
                    >
                        {parsing ? '解析中...' : '🔍 解析并预览'}
                    </button>
                    <Link
                        href={`/entries?month=${periodYearMonth}`}
                        className="text-sm text-muted hover:text-brand-deep"
                    >
                        取消
                    </Link>
                    {existingDraftCount > 0 ? (
                        <span className="text-xs text-muted ml-auto">
                            💡 本月已有 {existingDraftCount} 名草稿,本次导入会追加进去
                        </span>
                    ) : (
                        <span className="text-xs text-muted ml-auto">
                            💡 导入完成后可继续手动添加或再传一份
                        </span>
                    )}
                </div>
            </div>

            {error && (
                <div className="bg-strawberry/20 text-red-700 rounded-soft p-4 animate-wiggle">
                    ❌ {error}
                </div>
            )}

            {/* 解析结果 */}
            {result && !result.ok && (
                <div className="bg-strawberry/20 text-red-700 rounded-bubble p-5 animate-wiggle">
                    <div className="font-semibold mb-2">解析失败</div>
                    <div className="text-sm">{result.error}</div>
                </div>
            )}

            {result && result.ok && (
                <>
                    {/* 元数据总览 */}
                    <div className="bg-gradient-to-br from-brand-mist via-white to-blossom rounded-bubble p-5 shadow-leaf">
                        <h2 className="text-lg font-semibold text-brand-ink mb-3">
                            第 2 步 · 核对识别结果
                        </h2>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div>
                                <div className="text-xs text-muted">Excel 门店</div>
                                <div className="font-medium text-brand-ink">
                                    {result.storeName || '—'}
                                    {result.storeName &&
                                        !looseStoreMatch(result.storeName, storeName) && (
                                            <span
                                                className="text-orange-700 ml-2 text-xs"
                                                title={`你登录的是「${storeName}」`}
                                            >
                                                ⚠ 与你登录的「{storeName}」不太一致
                                            </span>
                                        )}
                                </div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">Excel 月份</div>
                                <div className="font-medium text-brand-ink">
                                    {result.yearMonthRaw ?? '—'}
                                    {result.yearMonth && result.yearMonth !== periodYearMonth && (
                                        <span className="text-strawberry ml-2 text-xs">
                                            ⚠ 与目标月份不一致
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">使用 Sheet</div>
                                <div className="font-medium text-brand-ink">
                                    {result.sheetUsed ?? '—'}
                                </div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">行数</div>
                                <div className="font-medium text-brand-ink">
                                    {result.rows.length} 行
                                </div>
                            </div>
                        </div>

                        {/* 状态摘要 */}
                        <div className="mt-4 pt-4 border-t border-line flex items-center gap-4 flex-wrap text-sm">
                            <span className="text-brand-deep">
                                ✅ {validRowCount} 行可导入
                            </span>
                            {diffRowCount > 0 && (
                                <span className="text-orange-700">
                                    ⚠️ {diffRowCount} 行需要核实
                                </span>
                            )}
                            {errorRowCount > 0 && (
                                <span className="text-red-700">
                                    🚫 {errorRowCount} 行错误,会被跳过
                                </span>
                            )}
                        </div>

                        {result.otherSheets && result.otherSheets.length > 0 && (
                            <div className="mt-3 text-xs text-muted">
                                💡 文件里还有其他 sheet:{result.otherSheets.join(' / ')}{' '}
                                — 当前导入的是上面那一个
                            </div>
                        )}
                    </div>

                    {/* 逐行预览 */}
                    <div className="space-y-3">
                        {result.rows.map((row) => (
                            <RowCard
                                key={row.rowNum}
                                row={row}
                                choices={choicesByRow.get(row.rowNum)}
                                onChoice={(field, choice) =>
                                    setChoice(row.rowNum, field, choice)
                                }
                            />
                        ))}
                    </div>

                    {/* 确认导入 */}
                    <div className="bg-white rounded-bubble shadow-leaf p-6 sticky bottom-4">
                        <div className="flex items-center justify-between gap-4 flex-wrap">
                            <div>
                                <h3 className="font-semibold text-brand-ink">
                                    第 3 步 · 确认导入
                                </h3>
                                <p className="text-xs text-muted mt-1">
                                    导入后会自动回到名册页 · 可以继续整店一键提交
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleImport}
                                disabled={importing || validRowCount === 0}
                                className="bg-brand hover:bg-brand-deep text-white font-medium px-6 py-3 rounded-soft shadow-leaf-lg transition disabled:opacity-50"
                            >
                                {importing
                                    ? '导入中...'
                                    : `🚀 导入 ${validRowCount} 名员工为草稿`}
                            </button>
                        </div>
                    </div>
                </>
            )}

            {/* 提示 */}
            {!result && (
                <div className="bg-blossom/40 rounded-bubble p-4 text-sm text-rose-ink/80 border border-petal/40">
                    💡 <b>使用提示:</b>
                    <ul className="list-disc list-inside mt-2 space-y-0.5 text-xs">
                        <li>支持《月度工资表-模板.xlsx》格式</li>
                        <li>读「参数设置」拿门店名 + 月份,「工资表」拿员工数据</li>
                        <li>本店标准:加班 ¥{overtimeRate}/h · 全勤奖 ¥{fullAttendanceBonus}</li>
                        <li>系统会重算每个字段,跟 Excel 不一致的会标红让你核对</li>
                    </ul>
                </div>
            )}
        </div>
    );
}

// ===========================================================
// 单行卡片
// ===========================================================
function RowCard({
    row,
    choices,
    onChoice,
}: {
    row: ParsedRow;
    choices: RowChoices | undefined;
    onChoice: (field: DiffField, choice: 'excel' | 'computed') => void;
}) {
    const hasErr = row.errors.length > 0;
    const hasDiff = row.diffs.length > 0;
    const hasWarn = row.warnings.length > 0;

    // 最终应付:有 diff 时按 choice;否则按 server 算的
    const finalTotalPayable = (() => {
        const d = row.diffs.find((d) => d.field === 'totalPayable');
        if (d) {
            const pick = choices?.totalPayable ?? 'excel';
            return pick === 'excel' ? d.excel : d.computed;
        }
        return row.computed.totalPayable;
    })();

    return (
        <div
            className={`bg-white rounded-bubble shadow-leaf-sm p-5 transition ${
                hasErr
                    ? 'ring-2 ring-strawberry/60 bg-strawberry/5'
                    : hasDiff
                      ? 'ring-1 ring-peach/40'
                      : ''
            }`}
        >
            {/* 头部 */}
            <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
                <div className="flex items-center gap-3">
                    {hasErr ? (
                        <span className="text-strawberry text-xl">🚫</span>
                    ) : hasDiff ? (
                        <span className="text-peach text-xl">⚠️</span>
                    ) : (
                        <span className="text-brand-deep text-xl">✅</span>
                    )}
                    <div>
                        <div className="font-semibold text-brand-ink">
                            {row.employeeName || `(姓名空)`}
                            <span className="text-xs text-muted ml-2">
                                第 {row.rowNum} 行 · {row.position || '?'}
                            </span>
                        </div>
                        {!hasErr && (
                            <div className="text-xs text-muted mt-0.5">
                                应付 {fmtMoney(finalTotalPayable)}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* 错误 */}
            {row.errors.length > 0 && (
                <div className="text-sm text-red-700 bg-strawberry/15 rounded-soft p-3 mb-3">
                    {row.errors.map((e, i) => (
                        <div key={i}>🚫 {e}</div>
                    ))}
                    <div className="text-xs text-muted mt-2">
                        这一行会被跳过,你可以在导入后到「添加员工」页手动加
                    </div>
                </div>
            )}

            {/* 警告 */}
            {hasWarn && (
                <div className="text-xs text-orange-700 bg-peach/15 rounded-soft p-3 mb-3 space-y-0.5">
                    {row.warnings.map((w, i) => (
                        <div key={i}>⚠️ {w}</div>
                    ))}
                </div>
            )}

            {/* Diff 选择 */}
            {hasDiff && (
                <div className="border-t border-line pt-3 space-y-3">
                    <div className="text-xs text-muted">
                        以下字段 Excel 跟系统算的不一样,选保留哪个:
                    </div>
                    {row.diffs.map((d) => (
                        <div
                            key={d.field}
                            className="bg-brand-mist/30 rounded-soft p-3"
                        >
                            <div className="text-sm font-medium text-brand-ink mb-2">
                                {FIELD_ZH[d.field]}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <label
                                    className={`flex items-start gap-2 p-2 rounded-soft cursor-pointer transition ${
                                        (choices?.[d.field] ?? 'excel') === 'excel'
                                            ? 'bg-white ring-2 ring-brand'
                                            : 'bg-white/50 hover:bg-white'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name={`diff_${row.rowNum}_${d.field}`}
                                        checked={(choices?.[d.field] ?? 'excel') === 'excel'}
                                        onChange={() => onChoice(d.field, 'excel')}
                                        className="mt-1 accent-brand"
                                    />
                                    <div className="text-xs">
                                        <div className="text-muted">Excel 值</div>
                                        <div className="font-num font-bold text-brand-ink text-base">
                                            {fmtMoney(d.excel)}
                                        </div>
                                    </div>
                                </label>
                                <label
                                    className={`flex items-start gap-2 p-2 rounded-soft cursor-pointer transition ${
                                        (choices?.[d.field] ?? 'excel') === 'computed'
                                            ? 'bg-white ring-2 ring-brand'
                                            : 'bg-white/50 hover:bg-white'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name={`diff_${row.rowNum}_${d.field}`}
                                        checked={(choices?.[d.field] ?? 'excel') === 'computed'}
                                        onChange={() => onChoice(d.field, 'computed')}
                                        className="mt-1 accent-brand"
                                    />
                                    <div className="text-xs">
                                        <div className="text-muted">系统重算</div>
                                        <div className="font-num font-bold text-brand-ink text-base">
                                            {fmtMoney(d.computed)}
                                        </div>
                                    </div>
                                </label>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* 字段细节(折叠) */}
            {!hasErr && (
                <details className="mt-3 text-xs">
                    <summary className="cursor-pointer text-muted hover:text-brand-deep">
                        查看全部字段
                    </summary>
                    <div className="grid grid-cols-3 md:grid-cols-4 gap-2 mt-2 text-xs">
                        <Cell label="应出勤" v={row.standardAttendance} />
                        <Cell label="实际出勤" v={row.actualAttendance} />
                        <Cell label="基础工资" v={fmtMoney(row.baseSalary)} />
                        <Cell label="加班小时" v={row.overtimeHours} />
                        <Cell label="节日天数" v={row.holidayDays} />
                        <Cell
                            label="全勤奖"
                            v={row.giveFullAttendanceBonus ? '给' : '不给'}
                        />
                        <Cell label="夜班补贴" v={fmtMoney(row.nightShiftBonus)} />
                        <Cell label="奖励" v={fmtMoney(row.reward)} />
                        <Cell label="工龄补贴" v={fmtMoney(row.seniorityBonus)} />
                        <Cell label="社保补贴" v={fmtMoney(row.socialSecuritySubsidy)} />
                        <Cell label="住房补贴" v={fmtMoney(row.housingSubsidy)} />
                        <Cell label="试工工资" v={fmtMoney(row.trialWorkPay)} />
                        <Cell label="罚款" v={fmtMoney(row.penalty)} />
                        <Cell label="住宿水电" v={fmtMoney(row.utilityFee)} />
                    </div>
                </details>
            )}
        </div>
    );
}

function Cell({ label, v }: { label: string; v: string | number }) {
    return (
        <div>
            <div className="text-muted">{label}</div>
            <div className="font-num text-brand-ink">{v}</div>
        </div>
    );
}
