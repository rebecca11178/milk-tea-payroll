import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { doBulkRotate } from '@/lib/rotate-passwords';

/**
 * 月度密码轮换 cron 接口
 *
 * 两种调用方式都允许:
 *   1) 部署后由 Vercel Cron 调用,带 header:
 *        X-Cron-Secret: <process.env.CRON_SECRET>
 *      vercel.json 加:
 *        {
 *          "crons": [{
 *            "path": "/api/auth/rotate-passwords",
 *            "schedule": "0 0 20 * *"   // UTC,每月 20 号 00:00
 *          }]
 *        }
 *      然后 Vercel Dashboard → Settings → Cron Secret 配 CRON_SECRET
 *
 *   2) 老板登录后从 /admin/managers 页点"立即手动轮换"按钮(走 server action,
 *      不走这里)。
 *
 *   3) 备用:调试时用 curl 带正确 secret 也能触发:
 *        curl -X POST -H "X-Cron-Secret: xxx" https://host/api/auth/rotate-passwords
 *
 * ⚠️ 注意:这接口会清掉本月所有店长密码。不要随便戳。
 */
export async function POST(req: NextRequest) {
    const providedSecret = req.headers.get('x-cron-secret');
    const expectedSecret = process.env.CRON_SECRET;

    // 方式一:cron 触发
    if (providedSecret && expectedSecret && providedSecret === expectedSecret) {
        const supabase = await createClient();
        const result = await doBulkRotate(supabase, '00000000-0000-0000-0000-000000000000', 'cron');

        if (!result.ok) {
            return NextResponse.json(
                { ok: false, error: result.error },
                { status: 500 },
            );
        }

        // ⚠️ cron 调用时不返回密码明文给响应体(响应可能被日志记录)
        return NextResponse.json({
            ok: true,
            rotated_count: result.results?.length ?? 0,
            note: '密码已轮换。请尽快联系各店长发新密码(在 audit_logs 找最近一次 bulk_rotate_password 之后,从老板手动入口查看)',
        });
    }

    // 方式二:登录用户调用(boss only)
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    const { data: me } = await supabase
        .from('users').select('name, role').eq('id', user.id).single();
    if (me?.role !== 'boss') {
        return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const result = await doBulkRotate(supabase, user.id, me?.name ?? '老板');
    if (!result.ok) {
        return NextResponse.json(
            { ok: false, error: result.error },
            { status: 500 },
        );
    }
    return NextResponse.json(result);
}
