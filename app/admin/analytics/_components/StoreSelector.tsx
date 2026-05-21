'use client';

import { useRouter, useSearchParams } from 'next/navigation';

export type StoreChip = {
    storeId: string;
    storeName: string;
    color: string;
};

export function StoreSelector({
    stores,
    current,
}: {
    stores: StoreChip[];
    current: string;
}) {
    const router = useRouter();
    const sp = useSearchParams();

    function go(value: string) {
        const params = new URLSearchParams(sp.toString());
        if (value === '') params.delete('store');
        else params.set('store', value);
        router.push(`/admin/analytics?${params.toString()}`);
    }

    const all = current === '';

    return (
        <div className="flex flex-wrap items-center gap-2">
            {/* 全部 chip */}
            <button
                onClick={() => go('')}
                className={`px-4 py-2 rounded-full text-sm font-medium transition shadow-leaf-sm ${
                    all
                        ? 'bg-gradient-to-br from-brand to-brand-deep text-white shadow-leaf'
                        : 'bg-white hover:bg-brand-mist text-brand-ink border border-line'
                }`}
            >
                🌐 全部对比
            </button>

            {/* 每店一个 chip */}
            {stores.map((s) => {
                const active = current === s.storeId;
                return (
                    <button
                        key={s.storeId}
                        onClick={() => go(s.storeId)}
                        className={`group px-4 py-2 rounded-full text-sm font-medium transition flex items-center gap-1.5 ${
                            active
                                ? 'text-white shadow-leaf-lg scale-105'
                                : 'bg-white hover:scale-105 text-brand-ink border border-line shadow-leaf-sm'
                        }`}
                        style={
                            active
                                ? {
                                      backgroundColor: s.color,
                                  }
                                : undefined
                        }
                    >
                        <span
                            className={`inline-block w-2 h-2 rounded-full ${active ? 'bg-white/80' : ''}`}
                            style={active ? undefined : { backgroundColor: s.color }}
                        />
                        🧋 {s.storeName}
                    </button>
                );
            })}
        </div>
    );
}
