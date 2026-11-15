type BrandMarkProps = {
  tone?: "light" | "dark";
  size?: "sm" | "md";
};

export default function BrandMark({ tone = "dark", size = "md" }: BrandMarkProps) {
  const isLight = tone === "light";
  const boxSize = size === "sm" ? "w-8 h-8 md:w-9 md:h-9" : "w-10 h-10";
  const wordSize = size === "sm" ? "text-lg" : "text-xl md:text-[1.4rem]";

  return (
    <span className="flex items-center gap-2.5">
      <span
        className={`${boxSize} flex items-center justify-center border ${
          isLight
            ? "border-inverse-foreground/25 bg-inverse-foreground/10 text-inverse-foreground"
            : "border-primary bg-primary text-primary-foreground"
        }`}
      >
        <span className="font-heading text-base leading-none">藏</span>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-heading ${wordSize} tracking-[0.12em] ${
            isLight ? "text-inverse-foreground" : "text-foreground"
          }`}
        >
          藏知
        </span>
        <span
          className={`mt-1 font-label text-[10px] tracking-[0.32em] ${
            isLight ? "text-inverse-foreground/65" : "text-muted-foreground"
          }`}
        >
          CANGZHI
        </span>
      </span>
    </span>
  );
}
