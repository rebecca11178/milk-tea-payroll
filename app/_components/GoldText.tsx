/**
 * 暴富金色文字
 *
 * - 默认 (variant='glow'):金光 + 跳动(原 v2 风格,夺目)
 * - mute 模式 (variant='mute'):香槟金 + 缓慢呼吸(v3 品牌深绿配套)
 */
export function GoldText({
    children,
    className = '',
    variant = 'glow',
}: {
    children: React.ReactNode;
    className?: string;
    variant?: 'glow' | 'mute';
}) {
    const cls = variant === 'mute' ? 'gold-mute' : 'gold-glow font-extrabold';
    return <span className={`${cls} ${className}`}>{children}</span>;
}
