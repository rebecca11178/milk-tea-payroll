'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { deleteEntryAction, batchDeleteEntriesAction } from '../actions';
import { hasBossEdit } from '@/lib/notes';

export type EntryRow = {
    id: string;
    employee_name: string;
    position: string;
    total_payable: number;
    net_pay: number;
    status: string;
    reject_reason: string | null;
    notes: string | null;
};

const fmtMoney = (v: number | string | null) =>
    `¥${Number(v ?? 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export function EmployeeTable({
    rows,
    canEdit,
}: {
    rows: EntryRow[];
    canEdit: boolean;
}) {
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [pending, startTransition] = useTransition();

    function toggleOne(id: string) {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    function toggleAll() {
        if (selected.size === rows.length) {
            setSelected(new Set());
        } else {
            setSelected(new Set(rows.map((r) => r.id)));
        }
    }

    function handleBatchDelete() {
        if (selected.size === 0) return;
        const n = selected.size;
        if (!confirm(`确定批量删除 ${n} 名员工?此操作不可撤销。`)) return;
        const fd = new FormData();
        fd.set('entry_ids', Array.from(selected).join(','));
        startTransition(async () => {
            await batchDeleteEntriesAction(fd);
        });
    }

    const allSelected = rows.length > 0 && selected.size === rows.length;

    return (
        <div className="bg-white rounded-bubble shadow-leaf-sm overflow-hidden">
            {/* 批量操作条 — 只在选中至少一个时显示 */}
            {canEdit && selected.size > 0 && (
                <div className="bg-strawberry/15 border-b border-strawberry/40 px-4 py-3 flex items-center justify-between flex-wrap gap-3 animate-bubble-pop">
                    <div className="text-sm text-red-700">
                        已选中 <b className="font-num">{selected.size}</b> 名员工
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setSelected(new Set())}
                            className="text-xs text-muted hover:text-brand-deep"
                        >
                            取消选择
                        </button>
                        <button
                            type="button"
                            onClick={handleBatchDelete}
                            disabled={pending}
                            className="bg-strawberry hover:bg-red-600 text-white font-medium text-xs px-4 py-2 rounded-soft shadow-leaf-sm transition disabled:opacity-50"
                        >
                            {pending ? '删除中...' : `🗑 批量删除 ${selected.size} 人`}
                        </button>
                    </div>
                </div>
            )}

            {/* 表头 */}
            <div
                className={`hidden md:grid gap-3 px-4 py-3 bg-brand-mist text-xs font-medium text-brand-ink ${
                    canEdit
                        ? 'grid-cols-[32px_1fr_80px_120px_120px_160px]'
                        : 'grid-cols-[1fr_80px_120px_120px_160px]'
                }`}
            >
                {canEdit && (
                    <div>
                        <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleAll}
                            className="accent-brand-deep cursor-pointer"
                            title="全选 / 取消全选"
                        />
                    </div>
                )}
                <div>员工</div>
                <div>岗位</div>
                <div className="text-right">应付</div>
                <div className="text-right">实发</div>
                <div className="text-right">操作</div>
            </div>

            {/* 数据行 */}
            {rows.map((e) => {
                const isChecked = selected.has(e.id);
                return (
                    <div
                        key={e.id}
                        className={`grid grid-cols-2 ${
                            canEdit
                                ? 'md:grid-cols-[32px_1fr_80px_120px_120px_160px]'
                                : 'md:grid-cols-[1fr_80px_120px_120px_160px]'
                        } gap-3 px-4 py-3 border-t border-line items-center hover:bg-brand-mist/40 transition ${
                            isChecked ? 'bg-strawberry/5' : ''
                        }`}
                    >
                        {canEdit && (
                            <div className="md:col-span-1 col-span-2 -mb-2 md:mb-0">
                                <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleOne(e.id)}
                                    className="accent-brand-deep cursor-pointer"
                                />
                            </div>
                        )}
                        <div className="font-medium text-brand-ink flex items-center gap-1.5">
                            {e.employee_name}
                            {hasBossEdit(e.notes) && (
                                <span
                                    title="老板修改过"
                                    className="text-xs bg-blueberry/30 text-blue-800 px-1.5 py-0.5 rounded-full"
                                >
                                    🔔 已调整
                                </span>
                            )}
                        </div>
                        <div className="text-sm text-muted">{e.position}</div>
                        <div className="text-right font-num text-sm">
                            {fmtMoney(e.total_payable)}
                        </div>
                        <div className="text-right font-num text-sm font-medium text-brand-deep">
                            {fmtMoney(e.net_pay)}
                        </div>
                        <div className="flex gap-3 justify-end items-center text-xs">
                            {canEdit ? (
                                <>
                                    <Link
                                        href={`/entries/${e.id}/edit`}
                                        className="text-brand-deep hover:underline"
                                    >
                                        编辑
                                    </Link>
                                    <form action={deleteEntryAction}>
                                        <input
                                            type="hidden"
                                            name="entry_id"
                                            value={e.id}
                                        />
                                        <button
                                            type="submit"
                                            className="text-strawberry hover:underline"
                                        >
                                            删除
                                        </button>
                                    </form>
                                </>
                            ) : (
                                <span className="text-muted">—</span>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
