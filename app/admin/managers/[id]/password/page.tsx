import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PasswordForm } from './PasswordForm';

export default async function ManagerPasswordPage({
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

    const { data: manager } = await supabase
        .from('users')
        .select('id, name, store_id, is_active, stores(name)')
        .eq('id', id)
        .eq('role', 'manager')
        .single();
    if (!manager) notFound();

    // 从 admin API 反查 email
    const adminUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users/${id}`;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const userRes = await fetch(adminUrl, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    const userBody = userRes.ok ? await userRes.json() : null;
    const email = userBody?.email ?? '—';

    const storeName =
        (manager.stores as unknown as { name: string } | null)?.name ?? '未分配';

    return (
        <PasswordForm
            managerId={manager.id}
            managerName={manager.name}
            email={email}
            storeName={storeName}
        />
    );
}
