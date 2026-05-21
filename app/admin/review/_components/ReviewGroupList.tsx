'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { batchRejectGroupsAction } from '../actions';

export type GroupListItem = {
    storeId: string;
    storeName: string;
    storeFullName: string | null;
    entryCount: number;
    totalPayable: number;
    totalNet: number;
    status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'mixed';
    earliestSubmittedAt: string | null;
};

const fmtMoney = (v: number | string | null) =>
    `¥${Number(v ?? 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const fmtDate = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// 只有这些状态的店允许被批量驳回(草稿没必要驳)
const REJECTABLE = new Set(['submitted', 'approved', 'mixed']);

export function ReviewGroupList({
    groups,
    periodId,
    periodLabel,
}: {
    groups: GroupListItem[];
    periodId: string;
    periodLabel: string;
}) {
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [reason, setReason] = useState('');
    const [pending, startTransition] = useTransition();

    const rejectableStoreIds = groups
        .filter((g) => REJECTABLE.has(g.status))
        .map((g) => g.storeId);

    function toggleOne(storeId: string) {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(storeId)) next.delete(storeId);
            else next.add(storeId);
            return next;
        });
    }

    function toggleAll() {
        if (selected.size === rejectableStoreIds.length && rejectableStoreIds.length > 0) {
            setSelected(new Set());
        } else {
            setSelected(new Set(rejectableStoreIds));
        }
    }

    function handleBatchReject() {
        if (selected.size === 0) return;
        if (!reason.trim()) {
            alert('请先填写驳回原因');
            return;
        }
        const n = selected.size;
        if (!confirm(`确定批量驳回 ${n} 家店?店长会看到这个原因。`)) return;
        const fd = new FormData();
        fd.set('period_id', periodId);
        fd.set('store_ids', Array.from(selected).join(','));
        fd.set('reject_reason', reason.trim());
        startTransition(async () => {
            await batchRejectGroupsAction(fd);
        });
    }

    return (
        <>
            {/* 批量操作条 — 顶上贴着 */}
            {rejectableStoreIds.length > 0 && (
                <div className="bg-white rounded-bubble shadow-leaf-sm p-4 mb-4 flex items-center gap-3 flex-wrap">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                            type="checkbox"
                            checked={
                                selected.size === rejectableStoreIds.length &&
                                rejectableStoreIds.length > 0
                            }
                            onChange={toggleAll}
                            className="accent-strawberry"
                        />
                        全选可驳回的 {rejectableStoreIds.length} 家店
                    </label>
                    {selected.size > 0 && (
                        <span className="text-xs text-muted">
                            已选 <b className="text-red-700">{selected.size}</b> 家
                        </span>
                    )}
                </div>
            )}

            {/* 列表 */}
            <div className="space-y-3 pb-32">
                {groups.map((g) => {
                    const canReject = REJECTABLE.has(g.status);
                    const isChecked = selected.has(g.storeId);
                    return (
                        <div
                            key={g.storeId}
                            className={`block bg-white rounded-bubble shadow-leaf-sm hover:shadow-leaf-lg p-5 transition group relative ${
                                isChecked ? 'ring-2 ring-strawberry/60' : ''
                            }`}
                        >
                            <div className="flex items-start gap-3">
                                {/* 左侧 checkbox(不可驳的店占位但禁用) */}
                                <div className="pt-1.5">
                                    <input
                                        type="checkbox"
                                        checked={isChecked}
                                        disabled={!canReject}
                                        onChange={() => toggleOne(g.storeId)}
                                        className="accent-strawberry cursor-pointer disabled:cursor-not-allowed disabled:opacity-30"
                                        title={
                                            canReject
                                                ? '勾选以批量驳回这家店'
                                                : '此状态不支持批量驳回'
                                        }
                                    />
                                </div>

                                {/* 主体内容 */}
                                <Link
                                    href={`/admin/review/${periodId}/${g.storeId}`}
                                    className="flex-1 block"
                                >
                                    <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
                                        <div className="flex items-center gap-3">
                                            <span className="text-2xl">🏪</span>
                                            <div>
                                                <div className="font-semibold text-brand-ink text-lg">
                                                    {g.storeName}
                                                </div>
                                                <div className="text-xs text-muted">
                                                    {g.storeFullName}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <GroupBadge status={g.status} />
                                            <span className="text-brand-deep opacity-0 group-hover:opacity-100 transition">
                                                →
                                            </span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div>
                                            <div className="text-xs text-muted">员工</div>
                                            <div className="font-num font-bold text-brand-ink">
                                                {g.entryCount} 人
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-muted">应发总额</div>
                                            <div className="font-num font-bold text-brand-ink">
                                                {fmtMoney(g.totalPayable)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-muted">实发总额</div>
                                            <div className="font-num font-bold text-brand-deep">
                                                {fmtMoney(g.totalNet)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-muted">提交时间</div>
                                            <div className="text-sm">
                                                {fmtDate(g.earliestSubmittedAt)}
                                            </div>
                                        </div>
                                    </div>
                                </Link>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* 底部固定操作条 — 选中后才出来 */}
            {selected.size > 0 && (
                <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-white rounded-pillow shadow-leaf-lg ring-2 ring-strawberry/40 p-4 w-[calc(100%-2rem)] max-w-3xl animate-bubble-pop">
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-3">
                        <div className="text-sm font-semibold text-red-700">
                            🚫 批量驳回 · 已选 {selected.size} 家店 · {periodLabel}
                        </div>
                        <button
                            type="button"
                            onClick={() => setSelected(new Set())}
                            className="text-xs text-muted hover:text-brand-deep"
                        >
                            取消选择
                        </button>
                    </div>
                    <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        rows={2}
                        placeholder="驳回原因(店长都会看到这条,请说清楚要改什么)"
                        className="w-full px-3 py-2 rounded-soft border border-line focus:border-strawberry focus:ring-2 focus:ring-strawberry/30 outline-none transition bg-white text-sm mb-3"
                    />
                    <div className="flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={handleBatchReject}
                            disabled={pending || !reason.trim()}
                            className="bg-strawberry hover:bg-red-600 text-white font-medium text-sm px-5 py-2.5 rounded-soft shadow-leaf-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {pending
                                ? '驳回中...'
                                : `🚫 批量驳回 ${selected.size} 家店`}
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}

function GroupBadge({ status }: { status: string }) {
    const map: Record<string, { label: string; cls: string }> = {
        draft: { label: '草稿', cls: 'bg-sunshine/40 text-yellow-800' },
        submitted: { label: '待审', cls: 'bg-peach/30 text-orange-800' },
        approved: { label: '已通过', cls: 'bg-brand-soft text-brand-ink' },
        rejected: { label: '已驳回', cls: 'bg-strawberry/30 text-red-700' },
        mixed: { label: '混合', cls: 'bg-blueberry/30 text-blue-800' },
    };
    const m = map[status] ?? { label: status, cls: 'bg-line text-muted' };
    return (
        <span className={`inline-block text-xs font-medium px-3 py-1 rounded-full ${m.cls}`}>
            {m.label}
        </span>
    );
}
