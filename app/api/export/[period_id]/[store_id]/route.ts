import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildStorePayrollXlsx } from '@/lib/excel';

export async function GET(
    _req: NextRequest,
    { params }: { params: Promise<{ period_id: string; store_id: string }> },
) {
    const { period_id, store_id } = await params;
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return new NextResponse('Unauthorized', { status: 401 });
    const { data: me } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();
    if (me?.role !== 'boss') return new NextResponse('Forbidden', { status: 403 });

    const { data: period } = await supabase
        .from('payroll_periods')
        .select('year_month, standard_attendance_days')
        .eq('id', period_id)
        .single();
    if (!period) return new NextResponse('Period not found', { status: 404 });

    const { data: store } = await supabase
        .from('stores')
        .select('name, full_name, overtime_rate, full_attendance_bonus')
        .eq('id', store_id)
        .single();
    if (!store) return new NextResponse('Store not found', { status: 404 });

    const { data: entries } = await supabase
        .from('payroll_entries')
        .select('*')
        .eq('period_id', period_id)
        .eq('store_id', store_id)
        .eq('status', 'approved')
        .order('employee_name');

    if (!entries || entries.length === 0) {
        return new NextResponse(
            `本店本月没有"已通过"的工资条,不能导出`,
            { status: 400 },
        );
    }

    const { buffer, filename } = await buildStorePayrollXlsx({
        yearMonth: period.year_month,
        storeName: store.name,
        storeFullName: store.full_name ?? null,
        standardAttendance: period.standard_attendance_days,
        overtimeRate: Number(store.overtime_rate),
        fullAttendanceBonus: Number(store.full_attendance_bonus),
        entries: entries as any,
    });

    return new NextResponse(buffer, {
        status: 200,
        headers: {
            'Content-Type':
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
            'Cache-Control': 'no-store',
        },
    });
}
