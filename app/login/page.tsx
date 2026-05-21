'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { GoldText } from '../_components/GoldText';

export default function LoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setErr('');
        setLoading(true);

        const supabase = createClient();
        const { error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
        });

        if (error) {
            setLoading(false);
            // 把英文报错转成友好中文
            const msg = error.message.toLowerCase();
            if (msg.includes('invalid login')) {
                setErr('邮箱或密码不对 🙈');
            } else if (msg.includes('email not confirmed')) {
                setErr('邮箱还没验证,去 Supabase 后台把这个用户的 Auto Confirm 打开');
            } else {
                setErr(error.message);
            }
            return;
        }

        router.push('/');
        router.refresh();
    }

    return (
        <main className="min-h-screen flex items-center justify-center px-4 relative overflow-hidden">
            {/* 飘浮装饰 */}
            <div className="absolute top-[12%] left-[10%] text-3xl animate-drift opacity-70 pointer-events-none select-none">🌸</div>
            <div className="absolute top-[18%] right-[14%] text-2xl animate-drift-slow opacity-60 pointer-events-none select-none">🍃</div>
            <div className="absolute bottom-[20%] left-[15%] text-2xl animate-sparkle opacity-70 pointer-events-none select-none">✨</div>
            <div className="absolute bottom-[15%] right-[10%] text-3xl animate-drift opacity-60 pointer-events-none select-none">🫧</div>
            <div className="absolute top-[40%] left-[6%] text-xl animate-sparkle opacity-50 pointer-events-none select-none" style={{ animationDelay: '0.8s' }}>✨</div>
            <div className="absolute top-[55%] right-[8%] text-xl animate-drift-slow opacity-60 pointer-events-none select-none" style={{ animationDelay: '1.4s' }}>🌿</div>

            <div className="w-full max-w-md animate-bubble-pop relative">
                {/* 标题 */}
                <div className="text-center mb-8">
                    <div className="text-6xl mb-2 animate-leaf-float relative inline-block">
                        🧋
                        <span className="absolute -top-1 -right-3 text-sm animate-sparkle">✨</span>
                        <span className="absolute -bottom-1 -left-3 text-sm animate-sparkle" style={{ animationDelay: '0.6s' }}>💰</span>
                    </div>
                    <h1 className="text-3xl font-bold text-brand-ink mb-1">
                        <GoldText>暴富</GoldText>奶茶店工资管理系统
                    </h1>
                    <p className="text-muted">小奶茶又见面啦 🌱 祝你今天暴富~</p>
                </div>

                {/* 卡片 */}
                <form
                    onSubmit={handleSubmit}
                    className="bg-white rounded-pillow shadow-dual p-8 space-y-5 relative ring-1 ring-petal/30"
                >
                    <div>
                        <label className="block text-sm font-medium text-brand-ink mb-2">
                            邮箱
                        </label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="your@email.com"
                            className="w-full px-4 py-3 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-brand-ink mb-2">
                            密码
                        </label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-4 py-3 rounded-soft border border-line focus:border-brand focus:ring-2 focus:ring-brand-bud outline-none transition"
                        />
                    </div>

                    {err && (
                        <div className="bg-strawberry/20 text-red-700 px-4 py-3 rounded-soft text-sm animate-wiggle">
                            {err}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-gradient-to-br from-brand to-brand-deep hover:from-brand-deep hover:to-brand-ink text-white font-medium py-3 rounded-soft shadow-leaf hover:shadow-leaf-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? '小奶茶正在努力...' : '登录 🌱'}
                    </button>
                </form>

                <p className="text-center text-muted text-sm mt-6">
                    一个为奶茶店做的小工具 · v0.1
                </p>
            </div>
        </main>
    );
}
