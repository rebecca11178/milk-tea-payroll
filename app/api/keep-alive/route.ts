import { NextResponse, type NextRequest } from 'next/server';

/**
 * Supabase 保活 cron
 *
 * Supabase 免费版 7 天没活动会自动暂停。
 * 每天调一次极轻的 REST 查询,让项目永远"活着"。
 *
 * 由 Vercel Cron 每天调用,详见 vercel.json。
 * 也可手动 curl 触发(带正确 X-Cron-Secret)。
 */
export async function GET(req: NextRequest) {
    // Vercel Cron 会自带 user-agent: vercel-cron/1.0
    // 手动调用必须带 X-Cron-Secret
    const isVercelCron = req.headers.get('user-agent')?.includes('vercel-cron');
    const providedSecret = req.headers.get('x-cron-secret');
    const expectedSecret = process.env.CRON_SECRET;

    if (!isVercelCron && providedSecret !== expectedSecret) {
        return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    try {
        // 最便宜的查询:HEAD 一下任意一张表的 0 行
        const r = await fetch(
            `${SUPABASE_URL}/rest/v1/users?select=id&limit=1`,
            {
                headers: {
                    apikey: SERVICE_KEY,
                    Authorization: `Bearer ${SERVICE_KEY}`,
                },
            },
        );
        const ok = r.ok;
        return NextResponse.json({
            ok,
            status: r.status,
            ts: new Date().toISOString(),
        });
    } catch (e) {
        return NextResponse.json(
            {
                ok: false,
                error: e instanceof Error ? e.message : String(e),
            },
            { status: 500 },
        );
    }
}
