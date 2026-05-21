'use client';

import { useRouter, useSearchParams } from 'next/navigation';

type Opt = { value: string; label: string };

export function AuditFilters({
    actions,
    targets,
    currentAction,
    currentTarget,
}: {
    actions: Opt[];
    targets: Opt[];
    currentAction: string;
    currentTarget: string;
}) {
    const router = useRouter();
    const sp = useSearchParams();

    function set(key: string, value: string) {
        const params = new URLSearchParams(sp.toString());
        if (value === '') params.delete(key);
        else params.set(key, value);
        router.push(`/admin/audit?${params.toString()}`);
    }

    return (
        <div className="flex flex-wrap items-end gap-4">
            <div>
                <div className="text-xs text-muted mb-1">动作</div>
                <select
                    value={currentAction}
                    onChange={(e) => set('action', e.target.value)}
                    className="px-3 py-2 rounded-soft border border-line bg-white focus:border-brand outline-none text-sm"
                >
                    <option value="">全部</option>
                    {actions.map((a) => (
                        <option key={a.value} value={a.value}>
                            {a.label}
                        </option>
                    ))}
                </select>
            </div>
            <div>
                <div className="text-xs text-muted mb-1">对象</div>
                <select
                    value={currentTarget}
                    onChange={(e) => set('target', e.target.value)}
                    className="px-3 py-2 rounded-soft border border-line bg-white focus:border-brand outline-none text-sm"
                >
                    <option value="">全部</option>
                    {targets.map((t) => (
                        <option key={t.value} value={t.value}>
                            {t.label}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}
