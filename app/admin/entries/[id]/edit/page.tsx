import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { EditForm } from './EditForm';

export default async function EditEntryPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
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

    const { data: entry } = await supabase
        .from('payroll_entries')
        .select(
            '*, stores(name, full_name, overtime_rate, full_attendance_bonus), payroll_periods(year_month, standard_attendance_days)',
        )
        .eq('id', id)
        .single();

    if (!entry) notFound();

    const store = entry.stores as {
        name: string;
        full_name: string | null;
        overtime_rate: number;
        full_attendance_bonus: number;
    };
    const period = entry.payroll_periods as {
        year_month: string;
        standard_attendance_days: number;
    };

    const groupUrl = `/admin/review/${entry.period_id}/${entry.store_id}`;

    return (
        <EditForm
            entryId={id}
            groupUrl={groupUrl}
            initial={{
                employee_name: entry.employee_name,
                position: entry.position,
                standard_attendance_days: Number(entry.standard_attendance_days ?? period.standard_attendance_days),
                give_full_attendance_bonus: Boolean(entry.give_full_attendance_bonus),
                actual_attendance: Number(entry.actual_attendance ?? 0),
                base_salary: Number(entry.base_salary ?? 0),
                overtime_hours: Number(entry.overtime_hours ?? 0),
                extra_attendance_pay: Number(entry.extra_attendance_pay ?? 0),
                holiday_days: Number(entry.holiday_days ?? 0),
                night_shift_bonus: Number(entry.night_shift_bonus ?? 0),
                profit_management: Number(entry.profit_management ?? 0),
                reward: Number(entry.reward ?? 0),
                seniority_bonus: Number(entry.seniority_bonus ?? 0),
                social_security_subsidy: Number(entry.social_security_subsidy ?? 0),
                housing_subsidy: Number(entry.housing_subsidy ?? 0),
                trial_work_pay: Number(entry.trial_work_pay ?? 0),
                penalty: Number(entry.penalty ?? 0),
                utility_fee: Number(entry.utility_fee ?? 0),
                notes: entry.notes ?? '',
            }}
            store={{
                name: store.name,
                overtime_rate: Number(store.overtime_rate),
                full_attendance_bonus: Number(store.full_attendance_bonus),
            }}
            period={{
                year_month: period.year_month,
                standard_attendance_days: period.standard_attendance_days,
            }}
        />
    );
}
