'use client';

import { useState } from 'react';
import Link from 'next/link';
import { resetOneManagerPasswordAction } from '../../actions';
import type { ResetPasswordResult } from '@/lib/rotate-passwords';

export function PasswordForm({
    managerId,
    managerName,
    email,
    storeName,
}: {
    managerId: string;
    managerName: string;
    email: string;
    storeName: string;
}) {
    const [customPwd, setCustomPwd] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<ResetPasswordResult | null>(null);
    const [err, setErr] = useState('');
    const [copied, setCopied] = useState(false);

    async function submit(useRandom: boolean) {
        setErr('');
        if (!useRandom && customPwd.length < 6) {
            setErr('密码至少 6 位');
            return;
        }
        const ok = window.confirm(
            useRandom
                ? `要为 ${managerName} 生成随机新密码吗?旧密码立刻作废`
                : `要把 ${managerName} 的密码改成你刚才输的吗?旧密码立刻作废`,
        );
        if (!ok) return;

        setLoading(true);
        const fd = new FormData();
        fd.set('manager_id', managerId);
        if (!useRandom) fd.set('new_password', customPwd);

        const res = await resetOneManagerPasswordAction(fd);
        setLoading(false);

        if (!res.ok) {
            setErr(res.error ?? '失败');
            return;
        }
        setResult(res);
        setCustomPwd('');
    }

    function copy() {
        if (!result?.newPassword) return;
        navigator.clipboard.writeText(result.newPassword);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }

    return (
        <main className="min-h-screen px-4 py-8 md:px-8">
            <div className="max-w-2xl mx-auto animate-bubble-pop">
                <div className="mb-6">
                    <Link
                        href="/admin/managers"
                        className="text-sm text-muted hover:text-brand-deep transition"
                    >
                        ← 返回店长账号
                    </Link>
                    <h1 className="text-2xl font-bold text-brand-ink mt-1">
                        🔑 改 {managerName} 的密码
                    </h1>
                </div>

                {/* 当前账号信息 */}
                <section className="bg-white rounded-bubble shadow-leaf-sm p-5 mb-6 grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                    <div>
                        <div className="text-xs text-muted">店长姓名</div>
                        <div className="font-medium text-brand-ink mt-1">{managerName}</div>
                    </div>
                    <div>
                        <div className="text-xs text-muted">邮箱(登录用)</div>
                        <div className="text-brand-ink mt-1 break-all">{email}</div>
                    </div>
                    <div>
                        <div className="text-xs text-muted">门店</div>
                        <div className="font-medium text-brand-ink mt-1">{storeName}</div>
                    </div>
                </section>

                {/* 成功结果 */}
                {result?.ok && result.newPassword && (
                    <section className="bg-brand-soft border border-brand rounded-bubble p-6 mb-6 animate-bubble-pop">
                        <div className="text-sm font-semibold text-brand-ink mb-3">
                            ✅ 已重置 · 新密码(只显示这一次)
                        </div>
                        <div className="flex items-center gap-3 bg-white rounded-soft p-4 border border-line">
                            <code className="font-mono text-xl font-bold text-brand-deep flex-1 select-all">
                                {result.newPassword}
                            </code>
                            <button
                                onClick={copy}
                                className="bg-brand hover:bg-brand-deep text-white text-sm font-medium px-3 py-2 rounded-soft transition"
                            >
                                {copied ? '✓ 已复制' : '复制'}
                            </button>
                        </div>
                        <p className="text-xs text-muted mt-3">
                            把这个密码告诉 <b>{result.name}</b>。离开本页后这串字符永久消失,
                            老板也看不到了(只在审计日志留下"改过密码"的记录,不存密码本身)。
                        </p>
                        <Link
                            href="/admin/managers"
                            className="inline-block mt-4 text-sm text-brand-deep hover:underline"
                        >
                            返回店长账号 →
                        </Link>
                    </section>
                )}

                {/* 表单 */}
                {!result?.ok && (
                    <section className="bg-white rounded-bubble shadow-leaf p-6 space-y-5">
                        <div>
                            <h2 className="text-lg font-semibold text-brand-ink mb-2">
                                方式 A:让系统随机生成
                            </h2>
                            <p className="text-xs text-muted mb-3">
                                14 位字母数字组合(剔除易混的 0/O/1/l/I)
                            </p>
                            <button
                                onClick={() => submit(true)}
                                disabled={loading}
                                className="w-full bg-brand hover:bg-brand-deep text-white font-medium py-3 rounded-soft shadow-leaf transition disabled:opacity-50"
                            >
                                {loading ? '生成中...' : '🎲 生成随机密码'}
                            </button>
                        </div>

                        <div className="border-t border-line pt-5">
                            <h2 className="text-lg font-semibold text-brand-ink mb-2">
                                方式 B:你自己设密码
                            </h2>
                            <p className="text-xs text-muted mb-3">至少 6 位</p>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={customPwd}
                                    onChange={(e) => setCustomPwd(e.target.value)}
                                    placeholder="自定义新密码"
                                    className="flex-1 px-3 py-3 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition bg-white text-sm font-mono"
                                />
                                <button
                                    onClick={() => submit(false)}
                                    disabled={loading || customPwd.length < 6}
                                    className="bg-brand-soft hover:bg-brand-bud text-brand-ink font-medium px-5 rounded-soft transition disabled:opacity-50"
                                >
                                    保存
                                </button>
                            </div>
                        </div>

                        {err && (
                            <div className="bg-strawberry/20 text-red-700 rounded-soft p-3 text-sm animate-wiggle">
                                ❌ {err}
                            </div>
                        )}
                    </section>
                )}
            </div>
        </main>
    );
}
