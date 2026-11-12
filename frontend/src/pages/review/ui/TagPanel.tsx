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
      <div className="rounded-lg border border-foreground-950/10 bg-background-100/70 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent-500 text-background-50">
              <i aria-hidden="true" className="ri-price-tag-3-line text-xs leading-none" />
            </span>
            <p className="text-[0.82rem] text-foreground-900">
              AI 从逐字稿里抽出{" "}
              <span className="font-label text-foreground-950">{recommendedValues.length}</span>{" "}
              个候选标签， 已采纳{" "}
              <span className="font-label text-foreground-950">{adoptedCount}</span> 个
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
          <span className="h-1 flex-1 overflow-hidden rounded bg-background-300">
            <span
              className="block h-full rounded bg-accent-500 transition-all"
              style={{ width: `${coverage}%` }}
            />
          </span>
          <span className="font-label text-[11px] text-foreground-500">{coverage}% 覆盖</span>
        </div>
      </div>

      <div className="space-y-3.5">
        {dimensions.map((dimension) => {
          const picks = recommended[dimension.id] ?? [];
          return (
            <section
              key={dimension.id}
              className="rounded-lg border border-foreground-950/10 p-3.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-heading text-[0.85rem] text-foreground-950">
                    {dimension.name}
                  </h3>
                  <span className="font-label text-[11px] uppercase tracking-wider text-foreground-400">
                    {dimension.code}
                  </span>
                  {picks.length > 0 ? (
                    <span className="whitespace-nowrap rounded border border-accent-300 bg-accent-50 px-1.5 py-0.5 text-[11px] text-accent-900">
                      推荐 {picks.length}
                    </span>
                  ) : null}
                </div>
                <span className="font-label text-[11px] text-foreground-400">
                  {dimension.values.filter((value) => selected.has(value)).length} 已选
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-foreground-500">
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
                          ? "border-primary-500 bg-primary-600 text-background-50"
                          : isPicked
                            ? "border-accent-400 bg-accent-50 text-accent-900 hover:bg-accent-100"
                            : "border-foreground-950/15 bg-background-50 text-foreground-600 hover:border-primary-300 hover:text-primary-700"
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

      <p className="rounded-lg bg-background-100 px-3 py-2.5 text-[12px] leading-relaxed text-foreground-500">
        标签只能从标准词表里选，避免同一个概念出现多种写法。跨系列聚合、知识点检索与数据集导出都依赖这一层的一致性。
      </p>
    </div>
  );
}
