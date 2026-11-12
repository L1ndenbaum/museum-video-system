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
            ? "border-background-50/25 bg-background-50/10 text-background-50"
            : "border-primary-600 bg-primary-600 text-background-50"
        }`}
      >
        <span className="font-heading text-base leading-none">藏</span>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-heading ${wordSize} tracking-[0.12em] ${
            isLight ? "text-background-50" : "text-foreground-950"
          }`}
        >
          藏知
        </span>
        <span
          className={`mt-1 font-label text-[10px] tracking-[0.32em] ${
            isLight ? "text-background-50/55" : "text-foreground-500"
          }`}
        >
          CANGZHI
        </span>
      </span>
    </span>
  );
}
