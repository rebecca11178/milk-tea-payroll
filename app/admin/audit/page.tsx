import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ACTION_META, TABLE_LABEL, type AuditAction, type AuditTargetTable } from '@/lib/audit';
import { AuditFilters } from './_components/AuditFilters';

const fmtTs = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};

type LogRow = {
    id: string;
    created_at: string;
    actor_id: string | null;
    actor_name: string | null;
    action: string;
    target_table: string;
    target_id: string | null;
    before_data: Record<string, unknown> | null;
    after_data: Record<string, unknown> | null;
};

const PAGE_SIZE = 100;

export default async function AuditLogPage({
    searchParams,
}: {
    searchParams: Promise<{ action?: string; target?: string }>;
}) {
    const sp = await searchParams;
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');
    const { data: me } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();
    if (me?.role !== 'boss') redirect('/');

    const actionFilter = sp.action ?? '';
    const targetFilter = sp.target ?? '';

    let q = supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

    if (actionFilter) q = q.eq('action', actionFilter);
    if (targetFilter) q = q.eq('target_table', targetFilter);

    const { data: logs } = await q;
    const rows = (logs ?? []) as LogRow[];

    const actionOptions = Object.entries(ACTION_META).map(([key, meta]) => ({
        value: key,
        label: `${meta.emoji} ${meta.label}`,
    }));
    const targetOptions = Object.entries(TABLE_LABEL).map(([key, label]) => ({
        value: key,
        label,
    }));

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-6xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                <header className="mb-8">
                    <Link
                        href="/"
                        className="text-[11px] uppercase tracking-[0.3em] font-mono hover:opacity-70 transition"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        ← Home
                    </Link>
                    <div
                        className="text-[10px] uppercase tracking-[0.4em] font-mono mt-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Audit Log · Last {PAGE_SIZE}
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            操作日志
                        </h1>
                        <div
                            className="h-px flex-1 mb-2"
                            style={{ background: 'var(--color-border-strong)' }}
                        />
                    </div>
                    <p
                        className="text-xs mt-2"
                        style={{ color: 'var(--color-text-dim)' }}
                    >
                        谁在什么时候做了什么 · 最近 {PAGE_SIZE} 条
                    </p>
                </header>

                {/* 筛选 */}
                <section
                    className="rounded-[16px] p-5 mb-6"
                    style={{
                        backgroundColor: 'var(--color-bg-surface)',
                        border: '1px solid var(--color-border-soft)',
                    }}
                >
                    <AuditFilters
                        actions={actionOptions}
                        targets={targetOptions}
                        currentAction={actionFilter}
                        currentTarget={targetFilter}
                    />
                </section>

                {/* 列表 */}
                <section>
                    <div className="flex items-baseline justify-between mb-4">
                        <span
                            className="text-[10px] uppercase tracking-[0.3em] font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / Logs
                        </span>
                        <span
                            className="text-xs font-mono"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            {rows.length} entries
                        </span>
                    </div>

                    {rows.length === 0 ? (
                        <div className="bg-white rounded-bubble shadow-leaf-sm p-10 text-center">
                            <div className="text-4xl mb-3">🌱</div>
                            <p className="text-muted">没有匹配的日志</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {rows.map((r) => (
                                <LogEntry key={r.id} log={r} />
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}

function LogEntry({ log }: { log: LogRow }) {
    const meta = ACTION_META[log.action as AuditAction] ?? {
        label: log.action,
        emoji: '·',
        cls: 'bg-line text-muted',
    };
    const tableLabel = TABLE_LABEL[log.target_table as AuditTargetTable] ?? log.target_table;
    const summary = summarizeLog(log);
    const hasDetails = !!log.before_data || !!log.after_data;

    return (
        <details className="bg-white rounded-bubble shadow-leaf-sm overflow-hidden group">
            <summary className="cursor-pointer px-4 py-3 hover:bg-brand-mist/40 transition list-none flex items-center gap-3 flex-wrap">
                <span className="text-xs text-muted font-num tabular-nums whitespace-nowrap">
                    {fmtTs(log.created_at)}
                </span>
                <span className="text-sm font-medium text-brand-ink">
                    {log.actor_name ?? '—'}
                </span>
                <span
                    className={`inline-block text-xs font-medium px-2 py-1 rounded-full ${meta.cls}`}
                >
                    {meta.emoji} {meta.label}
                </span>
                <span className="text-xs text-muted">{tableLabel}</span>
                <span className="text-sm text-ink flex-1 truncate">{summary}</span>
                {hasDetails && (
                    <span className="text-xs text-muted group-open:rotate-90 transition inline-block">
                        ▶
                    </span>
                )}
            </summary>
            {hasDetails && (
                <div className="px-4 pb-3 border-t border-line bg-brand-mist/20">
                    {log.before_data && (
                        <div className="mt-3">
                            <div className="text-xs font-medium text-muted mb-1">改前</div>
                            <pre className="text-xs font-mono bg-white p-2 rounded-soft border border-line overflow-x-auto">
                                {JSON.stringify(log.before_data, null, 2)}
                            </pre>
                        </div>
                    )}
                    {log.after_data && (
                        <div className="mt-3">
                            <div className="text-xs font-medium text-muted mb-1">
                                {log.before_data ? '改后' : '内容'}
                            </div>
                            <pre className="text-xs font-mono bg-white p-2 rounded-soft border border-line overflow-x-auto">
                                {JSON.stringify(log.after_data, null, 2)}
                            </pre>
                        </div>
                    )}
                </div>
            )}
        </details>
    );
}

// ============================================================
// 把 audit 一行总结成一句人话
// ============================================================
function summarizeLog(log: LogRow): string {
    const a = (log.after_data ?? {}) as Record<string, any>;
    const b = (log.before_data ?? {}) as Record<string, any>;

    switch (log.action as AuditAction) {
        case 'create_entry':
            return `加员工:${a.employee_name ?? ''} (${a.position ?? ''}) · 应付 ¥${a.total_payable ?? 0}`;
        case 'submit_group':
            return `${a.year_month ?? ''} 整店提交 ${a.entry_count ?? 0} 人`;
        case 'approve_group':
            return `${a.store_name ?? ''} · ${a.year_month ?? ''} 整店通过 ${a.entry_count ?? 0} 人`;
        case 'reject_group':
            return `${a.store_name ?? ''} · ${a.year_month ?? ''} 整店驳回 ${a.entry_count ?? 0} 人 · 原因:${a.reject_reason ?? ''}`;
        case 'update_entry_boss':
        case 'update_entry_own': {
            const name = a.employee_name ?? b.employee_name ?? '';
            const fields = Object.keys(a.fields ?? {});
            return `${name} 改了 ${fields.length} 个字段`;
        }
        case 'delete_entry':
            return `删员工:${b.employee_name ?? ''}`;
        case 'create_store':
            return `新建门店:${a.name ?? ''}`;
        case 'update_store': {
            const changeKeys = Object.keys(a.changes ?? {});
            return `改门店 "${a.store_name ?? ''}" · ${changeKeys.length} 项`;
        }
        case 'create_manager':
            return `新建店长:${a.name ?? ''} (${a.email ?? ''}) · 分配到 ${a.store_name ?? '—'}`;
        default:
            return '';
    }
}
