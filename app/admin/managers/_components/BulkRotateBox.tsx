'use client';

import { useState } from 'react';
import { bulkRotateManagerPasswordsAction } from '../actions';
import type { BulkRotateResult } from '@/lib/rotate-passwords';

function nextRotationDate(): string {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), 20);
    if (now.getDate() >= 20) {
        target.setMonth(target.getMonth() + 1);
    }
    return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-20`;
}

export function BulkRotateBox({ activeCount }: { activeCount: number }) {
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<BulkRotateResult | null>(null);
    const [err, setErr] = useState('');

    async function go() {
        if (
            !window.confirm(
                `要立刻把全部 ${activeCount} 个店长的密码都改成随机新值吗?旧密码会立刻作废。`,
            )
        ) {
            return;
        }
        setErr('');
        setLoading(true);
        const res = await bulkRotateManagerPasswordsAction();
        setLoading(false);
        if (!res.ok) {
            setErr(res.error ?? '失败');
            return;
        }
        setResult(res);
    }

    function copyAll() {
        if (!result?.results) return;
        const text = result.results
            .map(
                (r) =>
                    `${r.store_name} / ${r.name}\n邮箱:${r.email}\n密码:${r.new_password}`,
            )
            .join('\n\n');
        navigator.clipboard.writeText(text);
        alert('已复制全部 ' + result.results.length + ' 条到剪贴板');
    }

    if (result?.ok && result.results) {
        return (
            <section className="bg-brand-soft border border-brand rounded-bubble p-6 mb-8 animate-bubble-pop">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                    <div>
                        <div className="text-lg font-bold text-brand-ink">
                            ✅ 已轮换 {result.results.length} 个店长密码
                        </div>
                        <div className="text-xs text-muted mt-1">
                            ⚠️ 这些密码只显示这一次,离开本页就再也看不到了
                        </div>
                    </div>
                    <button
                        onClick={copyAll}
                        className="bg-brand hover:bg-brand-deep text-white font-medium px-4 py-2 rounded-soft shadow-leaf transition text-sm"
                    >
                        📋 复制全部
                    </button>
                </div>
                <div className="bg-white rounded-soft overflow-hidden border border-line">
                    <table className="w-full text-sm">
                        <thead className="bg-brand-mist text-brand-ink">
                            <tr>
                                <th className="text-left px-3 py-2 font-medium">门店</th>
                                <th className="text-left px-3 py-2 font-medium">姓名</th>
                                <th className="text-left px-3 py-2 font-medium">邮箱</th>
                                <th className="text-left px-3 py-2 font-medium">新密码</th>
                            </tr>
                        </thead>
                        <tbody>
                            {result.results.map((r) => (
                                <tr key={r.manager_id} className="border-t border-line">
                                    <td className="px-3 py-2 font-medium text-brand-ink">
                                        {r.store_name}
                                    </td>
                                    <td className="px-3 py-2 text-muted">{r.name}</td>
                                    <td className="px-3 py-2 text-muted text-xs break-all">
                                        {r.email}
                                    </td>
                                    <td className="px-3 py-2">
                                        <code className="font-mono text-xs font-bold text-brand-deep select-all bg-brand-mist/40 px-2 py-1 rounded">
                                            {r.new_password}
                                        </code>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="text-xs text-muted mt-3">
                    给每个店长发新密码后,这一页一关闭密码就消失了。审计日志会留"批量轮换"记录(不含密码)。
                </p>
            </section>
        );
    }

    return (
        <section className="bg-gradient-to-br from-brand-mist to-brand-soft rounded-bubble p-5 mb-8 shadow-leaf-sm">
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                    <div className="font-semibold text-brand-ink">
                        🔄 月度密码轮换
                    </div>
                    <div className="text-xs text-muted mt-1">
                        每月 20 号自动轮换(需部署后配 cron)· 下次自动轮换:
                        <b className="text-brand-deep ml-1">{nextRotationDate()}</b>
                    </div>
                </div>
                <button
                    onClick={go}
                    disabled={loading || activeCount === 0}
                    className="bg-brand hover:bg-brand-deep text-white font-medium px-5 py-2.5 rounded-soft shadow-leaf transition disabled:opacity-50 text-sm"
                >
                    {loading ? '小奶茶在生成...' : `🔄 立即手动轮换 (${activeCount} 个店长)`}
                </button>
            </div>
            {err && (
                <div className="mt-3 bg-strawberry/20 text-red-700 rounded-soft p-3 text-sm animate-wiggle">
                    ❌ {err}
                </div>
            )}
        </section>
    );
}
