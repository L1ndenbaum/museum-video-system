import type { TagDimension, Video } from "@/features/catalog-workspace";
import { ghostButton } from "@/shared/ui/primitives";

type TagPanelProps = {
  video: Video;
  dimensions: TagDimension[];
  recommended: Record<string, string[]>;
  onChange: (tags: string[]) => void;
};

export default function TagPanel({ video, dimensions, recommended, onChange }: TagPanelProps) {
  const selected = new Set(video.tags);
  const recommendedValues = dimensions.flatMap((dimension) => recommended[dimension.id] ?? []);
  const adoptedCount = recommendedValues.filter((value) => selected.has(value)).length;
  const coverage =
    recommendedValues.length === 0
      ? 0
      : Math.round((adoptedCount / recommendedValues.length) * 100);

  const toggle = (value: string) => {
    if (selected.has(value)) {
      onChange(video.tags.filter((tag) => tag !== value));
      return;
    }
    onChange([...video.tags, value]);
  };

  const adoptAll = () => {
    const merged = [...video.tags];
    recommendedValues.forEach((value) => {
      if (!merged.includes(value)) merged.push(value);
    });
    onChange(merged);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-muted/70 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-notice text-background">
              <i aria-hidden="true" className="ri-price-tag-3-line text-xs leading-none" />
            </span>
            <p className="text-[0.82rem] text-foreground">
              AI 从逐字稿里抽出{" "}
              <span className="font-label text-foreground">{recommendedValues.length}</span>{" "}
              个候选标签， 已采纳 <span className="font-label text-foreground">{adoptedCount}</span>{" "}
              个
            </p>
          </div>
          <button
            type="button"
            onClick={adoptAll}
            className={`${ghostButton} px-2.5 py-1 text-[12px]`}
          >
            <i aria-hidden="true" className="ri-magic-line text-xs leading-none" />
            采纳全部推荐
          </button>
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <span className="h-1 flex-1 overflow-hidden rounded bg-border">
            <span
              className="block h-full rounded bg-notice transition-all"
              style={{ width: `${coverage}%` }}
            />
          </span>
          <span className="font-label text-[11px] text-muted-foreground">{coverage}% 覆盖</span>
        </div>
      </div>

      <div className="space-y-3.5">
        {dimensions.map((dimension) => {
          const picks = recommended[dimension.id] ?? [];
          return (
            <section key={dimension.id} className="rounded-lg border border-border p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-heading text-[0.85rem] text-foreground">{dimension.name}</h3>
                  <span className="font-label text-[11px] uppercase tracking-wider text-muted-foreground">
                    {dimension.code}
                  </span>
                  {picks.length > 0 ? (
                    <span className="whitespace-nowrap rounded border border-notice/40 bg-notice/10 px-1.5 py-0.5 text-[11px] text-notice">
                      推荐 {picks.length}
                    </span>
                  ) : null}
                </div>
                <span className="font-label text-[11px] text-muted-foreground">
                  {dimension.values.filter((value) => selected.has(value)).length} 已选
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                {dimension.hint}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {dimension.values.map((value) => {
                  const active = selected.has(value);
                  const isPicked = picks.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggle(value)}
                      className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-2.5 py-1 text-[12px] transition-colors ${
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : isPicked
                            ? "border-notice/40 bg-notice/10 text-notice hover:bg-notice/10"
                            : "border-border bg-background text-muted-foreground hover:border-primary/35 hover:text-primary"
                      }`}
                    >
                      {isPicked && !active ? (
                        <i
                          aria-hidden="true"
                          className="ri-sparkling-line text-[11px] leading-none"
                        />
                      ) : null}
                      {value}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <p className="rounded-lg bg-muted px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
        标签只能从标准词表里选，避免同一个概念出现多种写法。跨系列聚合、知识点检索与数据集导出都依赖这一层的一致性。
      </p>
    </div>
  );
}
