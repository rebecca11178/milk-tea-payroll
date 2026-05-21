import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getOrCreatePeriod, currentYearMonth } from '@/lib/period';
import { UploadClient } from './UploadClient';

export default async function UploadExcelPage({
    searchParams,
}: {
    searchParams: Promise<{ month?: string }>;
}) {
    const sp = await searchParams;
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const { data: profile } = await supabase
        .from('users')
        .select('id, name, role, store_id')
        .eq('id', user.id)
        .single();
    if (profile?.role !== 'manager' || !profile.store_id) redirect('/');

    const { data: store } = await supabase
        .from('stores')
        .select('name, full_name, overtime_rate, full_attendance_bonus')
        .eq('id', profile.store_id)
        .single();

    const requestedYM = sp.month ?? currentYearMonth();
    const period = await getOrCreatePeriod(supabase, requestedYM);

    if (!period) {
        redirect('/entries?err=' + encodeURIComponent('月份格式不对'));
    }

    // 本月已有的草稿/驳回条目数(用来提示店长这次是追加,不是覆盖)
    const { count: existingDraftCount } = await supabase
        .from('payroll_entries')
        .select('*', { count: 'exact', head: true })
        .eq('period_id', period.id)
        .eq('store_id', profile.store_id)
        .in('status', ['draft', 'rejected']);

    return (
        <main
            className="min-h-screen px-4 py-10 md:px-8"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            <div className="max-w-5xl mx-auto animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
                <header className="mb-8">
                    <Link
                        href={`/entries?month=${period.year_month}`}
                        className="text-[11px] uppercase tracking-[0.3em] font-mono hover:opacity-70 transition"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        ← Roster
                    </Link>
                    <div
                        className="text-[10px] uppercase tracking-[0.4em] font-mono mt-3"
                        style={{ color: 'var(--color-text-faint)' }}
                    >
                        / Excel Upload · {period.year_month}
                    </div>
                    <div className="flex items-baseline gap-4 mt-1">
                        <h1
                            className="text-3xl font-bold"
                            style={{ color: 'var(--color-forest)' }}
                        >
                            上传 Excel
                        </h1>
                        <div
                            className="h-px flex-1 mb-2"
                            style={{ background: 'var(--color-border-strong)' }}
                        />
                        <span
                            className="text-xs uppercase tracking-widest font-mono"
                            style={{ color: 'var(--color-text-dim)' }}
                        >
                            {store?.name}
                        </span>
                    </div>
                    <p
                        className="text-xs mt-2"
                        style={{ color: 'var(--color-text-dim)' }}
                    >
                        填好月度工资表模板 → 上传 → 自动解析 → 核对 → 导入为草稿
                    </p>
                </header>

                <UploadClient
                    periodId={period.id}
                    periodYearMonth={period.year_month}
                    storeName={store?.name ?? ''}
                    overtimeRate={Number(store?.overtime_rate ?? 17)}
                    fullAttendanceBonus={Number(store?.full_attendance_bonus ?? 300)}
                    existingDraftCount={existingDraftCount ?? 0}
                />
            </div>
        </main>
    );
}
