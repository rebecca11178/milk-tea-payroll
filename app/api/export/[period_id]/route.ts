import { NextResponse, type NextRequest } from 'next/server';
import JSZip from 'jszip';
import { createClient } from '@/lib/supabase/server';
import { buildStorePayrollXlsx } from '@/lib/excel';

/**
 * 整月汇总导出
 * 仅当全部 active 门店都至少有 1 条 approved 时才允许
 * 返回 zip,内含每个门店一个 xlsx,文件名格式跟单店导出一致
 */
export async function GET(
    _req: NextRequest,
    { params }: { params: Promise<{ period_id: string }> },
) {
    const { period_id } = await params;
    const supabase = await createClient();

    // 仅老板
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

    // 工资期
    const { data: period } = await supabase
        .from('payroll_periods')
        .select('year_month, standard_attendance_days')
        .eq('id', period_id)
        .single();
    if (!period) return new NextResponse('Period not found', { status: 404 });

    // 全部 active 门店
    const { data: allStores } = await supabase
        .from('stores')
        .select('id, name, full_name, overtime_rate, full_attendance_bonus, sort_order')
        .eq('is_active', true)
        .order('sort_order');

    if (!allStores || allStores.length === 0) {
        return new NextResponse('没有门店', { status: 400 });
    }

    // 拉本期所有 entries(各种状态)
    const { data: allEntries } = await supabase
        .from('payroll_entries')
        .select('*')
        .eq('period_id', period_id);

    // 规则:凡是"提交过"(submitted/rejected)的店必须都已 approved
    //   draft 不算(店长还没提交,跳过)
    //   approved 才进 zip
    const storeStatuses = new Map<string, Set<string>>();
    for (const e of allEntries ?? []) {
        if (!storeStatuses.has(e.store_id)) storeStatuses.set(e.store_id, new Set());
        storeStatuses.get(e.store_id)!.add(e.status);
    }

    const pendingStoreNames: string[] = [];
    for (const [storeId, statuses] of storeStatuses) {
        if (statuses.has('submitted') || statuses.has('rejected')) {
            const s = allStores.find((x) => x.id === storeId);
            if (s) pendingStoreNames.push(s.name);
        }
    }

    if (pendingStoreNames.length > 0) {
        return new NextResponse(
            `还有 ${pendingStoreNames.length} 家待审:${pendingStoreNames.join(', ')}。审完才能批量导出。`,
            { status: 400 },
        );
    }

    const approvedEntries = (allEntries ?? []).filter((e) => e.status === 'approved');
    if (approvedEntries.length === 0) {
        return new NextResponse(
            '本月还没有审核通过的店,没东西可以导出',
            { status: 400 },
        );
    }

    const approvedStoreIds = new Set(approvedEntries.map((e) => e.store_id));

    // 按门店分组,生成 xlsx,塞进 zip
    const zip = new JSZip();
    const [yearStr, monthStr] = period.year_month.split('-');
    const zipTitle = `${yearStr}年${monthStr}月 奶茶店工资单汇总`;

    for (const store of allStores) {
        const storeEntries = (approvedEntries ?? [])
            .filter((e) => e.store_id === store.id)
            .sort((a, b) => (a.employee_name ?? '').localeCompare(b.employee_name ?? ''));

        if (storeEntries.length === 0) continue;

        const { buffer, filename } = await buildStorePayrollXlsx({
            yearMonth: period.year_month,
            storeName: store.name,
            storeFullName: store.full_name ?? null,
            standardAttendance: period.standard_attendance_days,
            overtimeRate: Number(store.overtime_rate),
            fullAttendanceBonus: Number(store.full_attendance_bonus),
            entries: storeEntries as any,
        });

        zip.file(filename, buffer);
    }

    const zipBuffer = await zip.generateAsync({
        type: 'arraybuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
    });

    const zipFilename = `${zipTitle}.zip`;
    return new NextResponse(zipBuffer, {
        status: 200,
        headers: {
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(zipFilename)}`,
            'Cache-Control': 'no-store',
        },
    });
}
