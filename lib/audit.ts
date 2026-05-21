/**
 * 操作日志 helper
 * 每次 mutation 后调一下 writeAuditLog 写一条 audit_logs
 * RLS:任何登录用户可 insert,只有 boss 能 select
 *
 * 失败不阻断主流程(写不进就 console.error,业务继续)
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type AuditAction =
    | 'create_entry'       // 店长加员工
    | 'update_entry_own'   // 店长改自己的草稿
    | 'delete_entry'       // 店长/老板删条目
    | 'submit_group'       // 店长一键整店提交
    | 'approve_group'      // 老板整店通过
    | 'reject_group'       // 老板整店驳回
    | 'update_entry_boss'  // 老板改某条
    | 'create_store'       // 新建门店
    | 'update_store'       // 改门店信息
    | 'create_manager'     // 新建店长账号
    | 'reset_password'     // 改密码(单个)
    | 'bulk_rotate_password' // 批量轮换(月度)
    | 'delete_store'       // 删除门店
    | 'toggle_manager';    // 同步禁用/启用店长

export type AuditTargetTable =
    | 'payroll_entries'
    | 'stores'
    | 'users';

type WriteParams = {
    actorId: string;
    actorName: string;
    action: AuditAction;
    targetTable: AuditTargetTable;
    targetId?: string | null;
    beforeData?: unknown;
    afterData?: unknown;
};

export async function writeAuditLog(
    supabase: SupabaseClient,
    params: WriteParams,
): Promise<void> {
    try {
        const { error } = await supabase.from('audit_logs').insert({
            actor_id: params.actorId,
            actor_name: params.actorName,
            action: params.action,
            target_table: params.targetTable,
            target_id: params.targetId ?? null,
            before_data: params.beforeData ?? null,
            after_data: params.afterData ?? null,
        });
        if (error) {
            console.error('[audit] insert error:', error.message);
        }
    } catch (e) {
        console.error('[audit] unexpected:', e);
    }
}

// ============================================================
// 标签化:把 action code 转成中文 + 颜色 + emoji
// ============================================================
export const ACTION_META: Record<
    AuditAction,
    { label: string; emoji: string; cls: string }
> = {
    create_entry:      { label: '新增员工',     emoji: '➕', cls: 'bg-sunshine/40 text-yellow-800' },
    update_entry_own:  { label: '店长改字段',   emoji: '✎',  cls: 'bg-sunshine/40 text-yellow-800' },
    delete_entry:      { label: '删员工',       emoji: '🗑',  cls: 'bg-strawberry/30 text-red-700' },
    submit_group:      { label: '整店提交',     emoji: '📤', cls: 'bg-peach/30 text-orange-800' },
    approve_group:     { label: '整店通过',     emoji: '✓',  cls: 'bg-brand-soft text-brand-ink' },
    reject_group:      { label: '整店驳回',     emoji: '✗',  cls: 'bg-strawberry/30 text-red-700' },
    update_entry_boss: { label: '老板改字段',   emoji: '✎',  cls: 'bg-blueberry/30 text-blue-800' },
    create_store:      { label: '新建门店',     emoji: '🏪', cls: 'bg-brand-soft text-brand-ink' },
    update_store:      { label: '改门店',       emoji: '🏪', cls: 'bg-blueberry/30 text-blue-800' },
    create_manager:    { label: '新建店长账号', emoji: '👤', cls: 'bg-brand-soft text-brand-ink' },
    reset_password:    { label: '改密码',       emoji: '🔑', cls: 'bg-blueberry/30 text-blue-800' },
    bulk_rotate_password: { label: '批量轮换密码', emoji: '🔄', cls: 'bg-blueberry/30 text-blue-800' },
    delete_store:      { label: '删除门店',     emoji: '🗑',  cls: 'bg-strawberry/30 text-red-700' },
    toggle_manager:    { label: '店长启停',     emoji: '⚡', cls: 'bg-blueberry/30 text-blue-800' },
};

export const TABLE_LABEL: Record<AuditTargetTable, string> = {
    payroll_entries: '工资条目',
    stores: '门店',
    users: '账号',
};
