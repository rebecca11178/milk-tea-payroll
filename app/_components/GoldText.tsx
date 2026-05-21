/**
 * 暴富金光跳动文字
 * 用法:<GoldText>暴富</GoldText>
 * 也可以包别的字,但效果是为"暴富"两个字调的最舒服
 */
export function GoldText({
    children,
    className = '',
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return <span className={`gold-glow font-extrabold ${className}`}>{children}</span>;
}
