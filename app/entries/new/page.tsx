import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PayrollForm } from './PayrollForm';
import { getOrCreatePeriod, currentYearMonth } from '@/lib/period';

export default async function NewEntryPage({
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

    if (profile?.role !== 'manager') redirect('/');
    if (!profile.store_id) {
        return (
            <main className="min-h-screen flex items-center justify-center px-4">
                <div className="text-center bg-white rounded-bubble shadow-leaf p-10 max-w-md">
                    <div className="text-5xl mb-4">🤔</div>
                    <h2 className="text-xl font-bold text-brand-ink mb-2">
                        未关联门店
                    </h2>
                    <p className="text-muted text-sm mb-4">
                        请联系老板把你分配到一家门店
                    </p>
                    <Link href="/" className="text-brand-deep text-sm">
                        ← 返回首页
                    </Link>
                </div>
            </main>
        );
    }

    // 月份由 ?month= 决定,没传就用当前日历月。找不到的期自动建。
    const requestedYM = sp.month ?? currentYearMonth();
    const period = await getOrCreatePeriod(supabase, requestedYM);

    if (!period) {
        return (
            <main className="min-h-screen flex items-center justify-center px-4">
                <div className="text-center bg-white rounded-bubble shadow-leaf p-10 max-w-md">
                    <div className="text-5xl mb-4">⏸</div>
                    <h2 className="text-xl font-bold text-brand-ink mb-2">
                        月份格式不对
                    </h2>
                    <p className="text-muted text-sm mb-4">
                        ?month 必须是 YYYY-MM 格式
                    </p>
                    <Link href="/entries" className="text-brand-deep text-sm">
                        ← 回到本月名册
                    </Link>
                </div>
            </main>
        );
    }

    // 门店参数
    const { data: store } = await supabase
        .from('stores')
        .select('id, name, full_name, overtime_rate, full_attendance_bonus')
        .eq('id', profile.store_id)
        .single();

    if (!store) {
        return (
            <main className="min-h-screen flex items-center justify-center px-4">
                <p className="text-muted">门店信息加载失败</p>
            </main>
        );
    }

    return (
        <PayrollForm
            period={{
                id: period.id,
                year_month: period.year_month,
                standard_attendance_days: period.standard_attendance_days,
                open_date: period.open_date,
                close_date: period.close_date,
            }}
            store={{
                id: store.id,
                name: store.name,
                full_name: store.full_name,
                overtime_rate: Number(store.overtime_rate),
                full_attendance_bonus: Number(store.full_attendance_bonus),
            }}
            managerName={profile.name}
        />
    );
}
