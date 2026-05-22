'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { GoldText } from '../_components/GoldText';
import { claimDeviceAction } from './actions';

export default function LoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(false);

    // 从 URL ?err= 显示进来的会话原因(由其他页面强制登出后跳转过来)
    useEffect(() => {
        const reason = searchParams.get('err');
        if (!reason) return;
        if (reason === 'device_taken') {
            setErr(
                '该账号已在其他设备登录 · 请立即核实,重新登录,确认密码安全性',
            );
        } else if (reason === 'idle') {
            setErr('账号验证失败 · 您已超过 1 小时未操作,请重新登录');
        } else if (reason === 'manual') {
            // 主动登出,不显示错误
        } else {
            setErr(reason);
        }
    }, [searchParams]);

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
            const msg = error.message.toLowerCase();
            if (msg.includes('invalid login')) {
                setErr('用户名或密码不正确');
            } else if (msg.includes('email not confirmed')) {
                setErr('账号未激活,请联系管理员');
            } else {
                setErr(error.message);
            }
            return;
        }

        // 注册这台设备成为唯一活跃设备(挤掉其他设备)
        const claim = await claimDeviceAction();
        if (claim.error) {
            setLoading(false);
            setErr('登录成功但设备注册失败: ' + claim.error);
            return;
        }

        router.push('/');
        router.refresh();
    }

    return (
        <main
            className="min-h-screen relative overflow-hidden"
            style={{ backgroundColor: 'var(--color-bg-page)' }}
        >
            {/* ============ BACKGROUND COLOR BLOCKS ============ */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {/* 全屏 grid 点阵 — 中心稍重,边缘渐淡 */}
                <div
                    className="absolute inset-0 opacity-[0.5]"
                    style={{
                        backgroundImage:
                            'radial-gradient(circle, var(--color-border-soft) 1px, transparent 1px)',
                        backgroundSize: '28px 28px',
                        maskImage:
                            'radial-gradient(ellipse at center, black 30%, transparent 80%)',
                        WebkitMaskImage:
                            'radial-gradient(ellipse at center, black 30%, transparent 80%)',
                    }}
                />

                {/* ===== 右上角 深森林大色块组(响应式:移动端 60% 缩小)===== */}
                <div
                    className="absolute -top-20 -right-24 md:-top-28 md:-right-32"
                    style={{ transform: 'rotate(8deg)' }}
                >
                    {/* 主色块 — 渐变收边 */}
                    <div
                        className="w-[300px] h-[300px] md:w-[520px] md:h-[520px]"
                        style={{
                            background:
                                'linear-gradient(220deg, var(--color-forest) 0%, var(--color-forest) 55%, rgba(10,61,44,0.92) 80%, rgba(10,61,44,0.7) 100%)',
                            boxShadow: '0 30px 80px rgba(10, 61, 44, 0.18)',
                        }}
                    />
                    {/* 主块内部:左下偏暗小方块叠加 */}
                    <div
                        className="absolute bottom-[60px] left-[40px] w-[35px] h-[35px] md:bottom-[120px] md:left-[80px] md:w-[60px] md:h-[60px]"
                        style={{
                            backgroundColor: '#063A2A',
                            opacity: 0.55,
                        }}
                    />
                    {/* 内部右上:细金线 */}
                    <div
                        className="absolute top-[40px] right-[40px] w-[90px] h-[1.5px] md:top-[80px] md:right-[80px] md:w-[160px]"
                        style={{
                            background:
                                'linear-gradient(to right, transparent, var(--color-champagne-light), transparent)',
                        }}
                    />
                    {/* 内部右上:第二根更细的金线 */}
                    <div
                        className="absolute top-[55px] right-[55px] w-[55px] h-px md:top-[105px] md:right-[100px] md:w-[100px]"
                        style={{ backgroundColor: 'rgba(218, 168, 85, 0.5)' }}
                    />
                    {/* 内部下部:斜线 hatching 微纹理 */}
                    <div
                        className="absolute bottom-[30px] right-[70px] w-[45px] h-[45px] md:bottom-[60px] md:right-[140px] md:w-[80px] md:h-[80px] opacity-25"
                        style={{
                            backgroundImage:
                                'repeating-linear-gradient(45deg, var(--color-champagne) 0, var(--color-champagne) 0.5px, transparent 0.5px, transparent 5px)',
                        }}
                    />
                </div>

                {/* ===== 左下角 复古粉色块组(响应式) ===== */}
                <div
                    className="absolute -bottom-20 -left-20 md:-bottom-32 md:-left-32"
                    style={{ transform: 'rotate(-11deg)' }}
                >
                    {/* 主粉块 — 渐变 */}
                    <div
                        className="w-[260px] h-[260px] md:w-[460px] md:h-[460px]"
                        style={{
                            background:
                                'linear-gradient(45deg, rgba(232,212,218,0.85) 0%, rgba(232,212,218,0.7) 50%, rgba(232,212,218,0.35) 100%)',
                        }}
                    />
                    {/* 粉块内部:细粉线 */}
                    <div
                        className="absolute top-[60px] right-[50px] w-[70px] h-[1.5px] md:top-[100px] md:right-[80px] md:w-[120px]"
                        style={{
                            background:
                                'linear-gradient(to right, transparent, var(--color-vintage-rose), transparent)',
                            opacity: 0.6,
                        }}
                    />
                    {/* 粉块内部:小深粉方块 */}
                    <div
                        className="absolute top-[85px] right-[80px] w-[18px] h-[18px] md:top-[150px] md:right-[120px] md:w-[30px] md:h-[30px]"
                        style={{
                            backgroundColor: 'var(--color-vintage-rose)',
                            opacity: 0.35,
                        }}
                    />
                </div>

                {/* ===== 左上角小方块标记(保留,移动端缩小)===== */}
                <div
                    className="absolute top-5 left-5 w-9 h-9 md:top-7 md:left-7 md:w-12 md:h-12"
                    style={{ border: '2px solid var(--color-forest)' }}
                >
                    <div
                        className="absolute top-1.5 left-1.5 w-2 h-2 md:top-2 md:left-2 md:w-3 md:h-3"
                        style={{ backgroundColor: 'var(--color-champagne)' }}
                    />
                </div>

                {/* ===== 广州塔 · 小蛮腰轮廓 + 蓝图标注 ===== */}
                <svg
                    className="hidden md:block absolute pointer-events-none"
                    style={{
                        top: '7%',
                        left: '6%',
                        width: '120px',
                        height: '680px',
                        opacity: 0.55,
                    }}
                    viewBox="0 0 110 680"
                >
                    <g
                        stroke="var(--color-forest)"
                        fill="none"
                        strokeLinecap="round"
                    >
                        {/* 顶部天线 */}
                        <line x1="55" y1="0" x2="55" y2="75" strokeWidth="0.8" />
                        <circle cx="55" cy="2" r="1.3" fill="var(--color-forest)" />
                        <line x1="51" y1="22" x2="59" y2="22" strokeWidth="0.5" />
                        <line x1="52" y1="38" x2="58" y2="38" strokeWidth="0.5" />
                        <line x1="53" y1="55" x2="57" y2="55" strokeWidth="0.4" />

                        {/* 顶部观光舱(双层椭圆) */}
                        <ellipse cx="55" cy="82" rx="10" ry="2.8" strokeWidth="0.7" />
                        <ellipse cx="55" cy="87" rx="13" ry="3.5" strokeWidth="0.7" />

                        {/* 塔身轮廓 — 双曲线小蛮腰 */}
                        <path d="M 30 96 Q 45 310 35 580" strokeWidth="1.6" />
                        <path d="M 80 96 Q 65 310 75 580" strokeWidth="1.6" />

                        {/* 钻石格构架 — 交叉斜线 */}
                        <line
                            x1="30"
                            y1="96"
                            x2="75"
                            y2="580"
                            strokeWidth="0.35"
                            opacity="0.5"
                        />
                        <line
                            x1="80"
                            y1="96"
                            x2="35"
                            y2="580"
                            strokeWidth="0.35"
                            opacity="0.5"
                        />
                        <line
                            x1="30"
                            y1="96"
                            x2="55"
                            y2="310"
                            strokeWidth="0.3"
                            opacity="0.4"
                        />
                        <line
                            x1="80"
                            y1="96"
                            x2="55"
                            y2="310"
                            strokeWidth="0.3"
                            opacity="0.4"
                        />
                        <line
                            x1="35"
                            y1="580"
                            x2="55"
                            y2="310"
                            strokeWidth="0.3"
                            opacity="0.4"
                        />
                        <line
                            x1="75"
                            y1="580"
                            x2="55"
                            y2="310"
                            strokeWidth="0.3"
                            opacity="0.4"
                        />

                        {/* 水平环带 */}
                        <ellipse
                            cx="55"
                            cy="170"
                            rx="18"
                            ry="2.5"
                            strokeWidth="0.4"
                            opacity="0.55"
                        />
                        <ellipse
                            cx="55"
                            cy="240"
                            rx="12"
                            ry="2"
                            strokeWidth="0.4"
                            opacity="0.45"
                        />
                        <ellipse
                            cx="55"
                            cy="310"
                            rx="5"
                            ry="1.5"
                            strokeWidth="0.5"
                            opacity="0.7"
                        />
                        <ellipse
                            cx="55"
                            cy="380"
                            rx="11"
                            ry="2"
                            strokeWidth="0.4"
                            opacity="0.45"
                        />
                        <ellipse
                            cx="55"
                            cy="460"
                            rx="16"
                            ry="2.5"
                            strokeWidth="0.4"
                            opacity="0.55"
                        />
                        <ellipse
                            cx="55"
                            cy="530"
                            rx="19"
                            ry="3"
                            strokeWidth="0.4"
                            opacity="0.6"
                        />

                        {/* 底座基础 */}
                        <line x1="30" y1="585" x2="80" y2="585" strokeWidth="1" />
                        <line x1="34" y1="592" x2="76" y2="592" strokeWidth="0.6" />
                        <line x1="38" y1="599" x2="72" y2="599" strokeWidth="0.4" />
                    </g>

                    {/* 引线 + 蓝图风标注 */}
                    <g
                        fill="var(--color-text-dim)"
                        stroke="var(--color-text-dim)"
                    >
                        {/* 横向引线指向腰部 */}
                        <line
                            x1="60"
                            y1="310"
                            x2="92"
                            y2="310"
                            strokeWidth="0.4"
                            opacity="0.6"
                        />
                        <circle cx="55" cy="310" r="1.2" fill="var(--color-forest)" />
                        <text
                            x="96"
                            y="313"
                            fontSize="5"
                            fontFamily="monospace"
                            letterSpacing="0.5"
                            fill="var(--color-text-faint)"
                        >
                            WAIST
                        </text>
                    </g>

                    {/* 底部标签 */}
                    <g
                        fill="var(--color-text-dim)"
                        fontFamily="monospace"
                        opacity="0.75"
                    >
                        <text
                            x="55"
                            y="630"
                            textAnchor="middle"
                            fontSize="7"
                            letterSpacing="4"
                        >
                            广州塔
                        </text>
                        <text
                            x="55"
                            y="645"
                            textAnchor="middle"
                            fontSize="5"
                            letterSpacing="2"
                        >
                            CANTON TOWER
                        </text>
                        <text
                            x="55"
                            y="658"
                            textAnchor="middle"
                            fontSize="4.5"
                            letterSpacing="1.5"
                        >
                            600M · 113°27′E
                        </text>
                    </g>
                </svg>

                {/* ===== 中间竖线(保留,微妙地连接两端)===== */}
                <div
                    className="hidden md:block absolute top-[15%] bottom-[15%] left-1/2 w-px"
                    style={{
                        background:
                            'linear-gradient(to bottom, transparent 0%, var(--color-border-soft) 30%, var(--color-border-soft) 70%, transparent 100%)',
                    }}
                />

                {/* ===== 右下角斜线 hatching(移动端隐藏)===== */}
                <div
                    className="hidden md:block absolute bottom-20 right-12 w-20 h-20 opacity-30"
                    style={{
                        backgroundImage:
                            'repeating-linear-gradient(45deg, var(--color-forest) 0, var(--color-forest) 1px, transparent 1px, transparent 8px)',
                    }}
                />

                {/* ===== 右侧 · 奶茶杯 + 配料 简笔画 ===== */}
                <svg
                    className="hidden md:block absolute pointer-events-none"
                    style={{
                        bottom: '50px',
                        right: '4%',
                        width: '190px',
                        height: '420px',
                        opacity: 1,
                    }}
                    viewBox="0 0 180 420"
                >
                    <g
                        stroke="var(--color-forest)"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        {/* === 飘浮装饰:左上小茶叶(深绿叶 + 金色主脉)=== */}
                        <g transform="translate(18, 110) rotate(-25)">
                            <path
                                d="M 0 0 Q 14 -9 28 0 Q 14 9 0 0 Z"
                                strokeWidth="0.7"
                                fill="rgba(4, 120, 87, 0.45)"
                            />
                            <line
                                x1="3"
                                y1="0"
                                x2="26"
                                y2="0"
                                strokeWidth="0.5"
                                stroke="var(--color-champagne)"
                                opacity="1"
                            />
                            <line
                                x1="10"
                                y1="-3"
                                x2="11"
                                y2="3"
                                strokeWidth="0.3"
                                opacity="0.6"
                            />
                            <line
                                x1="17"
                                y1="-3.5"
                                x2="18"
                                y2="3.5"
                                strokeWidth="0.3"
                                opacity="0.6"
                            />
                        </g>

                        {/* === 主体:奶茶杯(下移 80px 让盖子清空绿块)=== */}
                        <g transform="translate(56, 140)">
                            {/* 吸管 — 两条平行细线 */}
                            <line
                                x1="34"
                                y1="0"
                                x2="34"
                                y2="22"
                                strokeWidth="0.8"
                            />
                            <line
                                x1="38"
                                y1="0"
                                x2="38"
                                y2="22"
                                strokeWidth="0.8"
                            />
                            <line
                                x1="34"
                                y1="0"
                                x2="38"
                                y2="0"
                                strokeWidth="0.7"
                            />

                            {/* 圆顶盖 */}
                            <path
                                d="M 10 28 Q 36 17 62 28"
                                strokeWidth="1.1"
                            />
                            <line
                                x1="10"
                                y1="28"
                                x2="62"
                                y2="28"
                                strokeWidth="1.1"
                            />
                            <line
                                x1="13"
                                y1="32"
                                x2="59"
                                y2="32"
                                strokeWidth="0.5"
                                opacity="0.6"
                            />

                            {/* 杯身 — 微微 taper */}
                            <path
                                d="M 13 35 L 18 132 L 54 132 L 59 35 Z"
                                strokeWidth="1.3"
                            />

                            {/* 杯内奶茶液体填色(温润奶茶色,加饱和)*/}
                            <path
                                d="M 14.5 56 L 18.5 131 L 53.5 131 L 57.5 56 Z"
                                fill="rgba(218, 168, 85, 0.45)"
                                stroke="none"
                            />

                            {/* 液面 line — 香槟金高亮 */}
                            <line
                                x1="16"
                                y1="56"
                                x2="56"
                                y2="56"
                                strokeWidth="0.8"
                                stroke="var(--color-champagne-deep)"
                                opacity="1"
                            />

                            {/* 杯内珍珠 — 不规则散布 */}
                            <circle
                                cx="23"
                                cy="92"
                                r="2.5"
                                fill="var(--color-forest)"
                                opacity="0.78"
                            />
                            <circle
                                cx="33"
                                cy="105"
                                r="2.5"
                                fill="var(--color-forest)"
                                opacity="0.78"
                            />
                            <circle
                                cx="44"
                                cy="98"
                                r="2.3"
                                fill="var(--color-forest)"
                                opacity="0.78"
                            />
                            <circle
                                cx="51"
                                cy="113"
                                r="2.5"
                                fill="var(--color-forest)"
                                opacity="0.78"
                            />
                            <circle
                                cx="28"
                                cy="118"
                                r="2"
                                fill="var(--color-forest)"
                                opacity="0.7"
                            />
                            <circle
                                cx="40"
                                cy="122"
                                r="2.2"
                                fill="var(--color-forest)"
                                opacity="0.78"
                            />

                            {/* 杯底椭圆 */}
                            <ellipse
                                cx="36"
                                cy="132"
                                rx="20"
                                ry="2"
                                strokeWidth="0.5"
                                opacity="0.55"
                            />
                        </g>

                        {/* === 引线 · STRAW 标注(对齐新位置 y=148)=== */}
                        <line
                            x1="94"
                            y1="148"
                            x2="115"
                            y2="148"
                            strokeWidth="0.4"
                            opacity="0.55"
                        />
                        <circle
                            cx="94"
                            cy="148"
                            r="0.9"
                            fill="var(--color-forest)"
                        />

                        {/* === 飘浮珍珠 · 右上(玫瑰粉,加饱和)=== */}
                        <circle
                            cx="148"
                            cy="195"
                            r="2.8"
                            fill="var(--color-vintage-rose)"
                            opacity="1"
                        />
                        <circle
                            cx="158"
                            cy="208"
                            r="2.2"
                            fill="var(--color-vintage-rose)"
                            opacity="0.95"
                        />
                        <circle
                            cx="152"
                            cy="218"
                            r="1.8"
                            fill="var(--color-vintage-rose)"
                            opacity="0.9"
                        />

                        {/* === 柠檬切片 · 右中(暖黄填色 + 香槟金描边,加饱和)=== */}
                        <g transform="translate(150, 295)">
                            <circle
                                cx="0"
                                cy="0"
                                r="12"
                                strokeWidth="1"
                                stroke="var(--color-champagne-deep)"
                                fill="rgba(252, 211, 77, 0.55)"
                            />
                            <circle
                                cx="0"
                                cy="0"
                                r="9"
                                strokeWidth="0.5"
                                stroke="var(--color-champagne-deep)"
                                opacity="1"
                                fill="rgba(252, 211, 77, 0.4)"
                            />
                            <line x1="-9" y1="0" x2="9" y2="0" strokeWidth="0.5" stroke="var(--color-champagne-deep)" opacity="0.85" />
                            <line x1="0" y1="-9" x2="0" y2="9" strokeWidth="0.5" stroke="var(--color-champagne-deep)" opacity="0.85" />
                            <line x1="-6.5" y1="-6.5" x2="6.5" y2="6.5" strokeWidth="0.5" stroke="var(--color-champagne-deep)" opacity="0.8" />
                            <line x1="-6.5" y1="6.5" x2="6.5" y2="-6.5" strokeWidth="0.5" stroke="var(--color-champagne-deep)" opacity="0.8" />
                        </g>

                        {/* === 冰块 · 左下(等距投影)=== */}
                        <g transform="translate(18, 315)">
                            <path d="M 0 0 L 14 0 L 17 -3.5 L 3 -3.5 Z" strokeWidth="0.75" />
                            <path d="M 0 0 L 0 14 L 14 14 L 14 0" strokeWidth="0.75" />
                            <line x1="14" y1="0" x2="17" y2="-3.5" strokeWidth="0.75" />
                            <line x1="14" y1="14" x2="17" y2="10.5" strokeWidth="0.75" />
                            <line x1="17" y1="-3.5" x2="17" y2="10.5" strokeWidth="0.75" />
                        </g>

                        {/* === 装饰小气泡圆(玫瑰粉,加饱和)=== */}
                        <circle
                            cx="52"
                            cy="333"
                            r="3.5"
                            strokeWidth="0.7"
                            stroke="var(--color-vintage-rose)"
                            fill="rgba(185, 141, 159, 0.45)"
                        />
                        <circle
                            cx="62"
                            cy="341"
                            r="2.2"
                            strokeWidth="0.6"
                            stroke="var(--color-vintage-rose)"
                            fill="rgba(185, 141, 159, 0.4)"
                        />
                        <circle
                            cx="56"
                            cy="345"
                            r="1.2"
                            strokeWidth="0.5"
                            stroke="var(--color-vintage-rose)"
                            fill="var(--color-vintage-rose)"
                        />
                    </g>

                    {/* === 标注小字 === */}
                    <g
                        fill="var(--color-text-dim)"
                        fontFamily="monospace"
                        opacity="0.75"
                    >
                        <text x="118" y="151" fontSize="4" letterSpacing="1">
                            STRAW
                        </text>
                        <text x="150" y="320" textAnchor="middle" fontSize="4" letterSpacing="1">
                            LEMON
                        </text>
                        <text x="26" y="345" textAnchor="middle" fontSize="4" letterSpacing="1">
                            ICE
                        </text>
                    </g>

                    {/* === 底部标签(紧贴杯底)=== */}
                    <g fill="var(--color-text-dim)" fontFamily="monospace" opacity="0.9">
                        {/* 分割线 */}
                        <line
                            x1="40"
                            y1="372"
                            x2="140"
                            y2="372"
                            stroke="var(--color-champagne-deep)"
                            strokeWidth="0.5"
                            opacity="0.6"
                        />

                        <text x="90" y="392" textAnchor="middle" fontSize="9" letterSpacing="6" fill="var(--color-forest)">
                            奶茶
                        </text>
                        <text x="90" y="407" textAnchor="middle" fontSize="5.5" letterSpacing="3" fill="var(--color-champagne-deep)">
                            BUBBLE TEA
                        </text>
                    </g>
                </svg>

                {/* ===== 飘浮小点缀(精致点7:打散视觉,不空)===== */}
                <div
                    className="absolute top-[35%] left-[12%] w-1.5 h-1.5"
                    style={{ backgroundColor: 'var(--color-champagne)' }}
                />
                <div
                    className="absolute top-[68%] left-[18%] w-1 h-1 rounded-full"
                    style={{ backgroundColor: 'var(--color-forest-mid)' }}
                />
                <div
                    className="absolute top-[25%] right-[35%] w-2 h-px"
                    style={{ backgroundColor: 'var(--color-vintage-rose)' }}
                />
                <div
                    className="absolute bottom-[35%] right-[20%] w-1 h-1"
                    style={{ backgroundColor: 'var(--color-champagne)' }}
                />

                {/* ===== 底部深森林条带(移动端文案缩短 + safe-area 让位)===== */}
                <div
                    className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-4 md:px-10 safe-bottom-band"
                    style={{
                        backgroundColor: 'var(--color-forest)',
                        minHeight: '36px',
                        paddingTop: '8px',
                        paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
                    }}
                >
                    <span
                        className="text-[9px] md:text-[10px] font-mono uppercase tracking-[0.2em] md:tracking-[0.3em]"
                        style={{ color: 'var(--color-forest-mist)' }}
                    >
                        / Secure · TLS 1.3
                    </span>
                    <span
                        className="text-[9px] md:text-[10px] font-mono uppercase tracking-[0.2em] md:tracking-[0.3em]"
                        style={{ color: 'var(--color-forest-mist)' }}
                    >
                        Baofu v1.0
                    </span>
                </div>
            </div>

            {/* ============ FORM CONTENT (centered) ============ */}
            <div className="relative z-10 min-h-screen flex items-center justify-center px-4 pb-20 pt-20 md:pt-0">
                <div className="w-full max-w-[420px]">
                    {/* Header */}
                    <div className="mb-9">
                        <div
                            className="text-[10px] uppercase tracking-[0.4em] mb-3 font-mono"
                            style={{ color: 'var(--color-text-faint)' }}
                        >
                            / Payroll System v1.0
                        </div>
                        <div className="flex items-baseline gap-4">
                            <h1
                                className="brand-wordmark text-4xl md:text-5xl"
                                style={{ color: 'var(--color-forest)' }}
                            >
                                BAOFU
                            </h1>
                            <div
                                className="h-px flex-1"
                                style={{
                                    background: 'var(--color-border-strong)',
                                }}
                            />
                        </div>
                        <p
                            className="mt-3 text-sm"
                            style={{ color: 'var(--color-text-mid)' }}
                        >
                            <GoldText variant="mute">暴富</GoldText>奶茶店 · 工资管理
                        </p>
                    </div>

                    {/* Form card */}
                    <form
                        onSubmit={handleSubmit}
                        className="rounded-[16px] p-7 space-y-5"
                        style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.96)',
                            border: '1px solid var(--color-border-soft)',
                            boxShadow: 'var(--shadow-mid)',
                            backdropFilter: 'blur(6px)',
                        }}
                    >
                        {/* USERNAME · 用户名 */}
                        <div>
                            <label className="flex items-baseline justify-between mb-2">
                                <span
                                    className="text-[10px] font-semibold tracking-[0.2em] uppercase font-mono"
                                    style={{ color: 'var(--color-text-dim)' }}
                                >
                                    Username
                                </span>
                                <span
                                    className="text-xs"
                                    style={{ color: 'var(--color-text-faint)' }}
                                >
                                    用户名
                                </span>
                            </label>
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="your@email.com"
                                className="w-full px-4 py-3 rounded-[8px] outline-none transition text-sm"
                                style={{
                                    backgroundColor: 'var(--color-bg-page)',
                                    border: '1px solid var(--color-border-soft)',
                                    color: 'var(--color-text-strong)',
                                }}
                            />
                        </div>

                        {/* PASSWORD · 密码 */}
                        <div>
                            <label className="flex items-baseline justify-between mb-2">
                                <span
                                    className="text-[10px] font-semibold tracking-[0.2em] uppercase font-mono"
                                    style={{ color: 'var(--color-text-dim)' }}
                                >
                                    Password
                                </span>
                                <span
                                    className="text-xs"
                                    style={{ color: 'var(--color-text-faint)' }}
                                >
                                    密码
                                </span>
                            </label>
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full px-4 py-3 rounded-[8px] outline-none transition text-sm"
                                style={{
                                    backgroundColor: 'var(--color-bg-page)',
                                    border: '1px solid var(--color-border-soft)',
                                    color: 'var(--color-text-strong)',
                                }}
                            />
                        </div>

                        {err && (
                            <div
                                className="px-4 py-3 rounded-[8px] text-sm"
                                style={{
                                    backgroundColor: 'rgba(252, 165, 165, 0.15)',
                                    color: '#B91C1C',
                                    border: '1px solid rgba(252, 165, 165, 0.3)',
                                }}
                            >
                                {err}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full font-medium py-3 rounded-[8px] transition disabled:opacity-50 disabled:cursor-not-allowed text-sm tracking-wider hover:opacity-90 tap-target"
                            style={{
                                backgroundColor: 'var(--color-forest)',
                                color: '#FAFAF7',
                                minHeight: '48px',
                            }}
                        >
                            {loading ? '登录中...' : 'Sign In  →'}
                        </button>
                    </form>
                </div>
            </div>
        </main>
    );
}
