import { useState, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";
import type { AssetTier, Video } from "@/features/catalog-workspace";
import { useWorkspace } from "@/features/catalog-workspace";
import type { NewVideoInput } from "@/features/catalog-workspace";
import {
  Field,
  Modal,
  ghostButton,
  inputClass,
  primaryButton,
  selectClass,
} from "@/shared/ui/primitives";
import { cn } from "@/shared/lib/cn";
import { tierMeta } from "@/entities/video";

type VideoFormModalProps = {
  open: boolean;
  editing: Video | null;
  onClose: () => void;
  onSubmit: (values: NewVideoInput, editingId?: string) => void;
};

function parseTags(raw: string) {
  return raw
    .split(/[、,，\s]+/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function VideoFormModalForm({ open, editing, onClose, onSubmit }: VideoFormModalProps) {
  const { videos, series, tagDimensions } = useWorkspace();
  const nextEpisodeOf = (seriesId: string) => {
    const maxEpisode = videos
      .filter((item) => item.seriesId === seriesId)
      .reduce((max, item) => Math.max(max, item.episode), 0);
    return String(maxEpisode + 1);
  };
  const initialSeriesId = series[0]?.id ?? "";

  const [form, setForm] = useState(
    editing
      ? {
          title: editing.title,
          minutes: (editing.duration / 60).toFixed(1),
          tier: editing.tier,
          seriesId: editing.seriesId,
          episode: String(editing.episode),
          lecturer: editing.lecturer,
          owner: editing.owner,
          tags: editing.tags.join("、"),
        }
      : {
          title: "",
          minutes: "",
          tier: "public" as AssetTier,
          seriesId: initialSeriesId,
          episode: nextEpisodeOf(initialSeriesId),
          lecturer: series[0]?.lecturer ?? "",
          owner: "宣教部 · 陆知微",
          tags: "",
        },
  );
  const [error, setError] = useState("");

  const activeSeries = series.find((item) => item.id === form.seriesId);
  // 跨维度各取一个高频词作为快捷选项，避免同一维度堆砌折行。
  const tagSuggestions = tagDimensions
    .slice(0, 6)
    .map((dimension) => dimension.values[2] ?? dimension.values[0])
    .filter((value): value is string => Boolean(value));
  const selectedTags = new Set(parseTags(form.tags));

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setError("");
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleTag = (value: string) => {
    setError("");
    const current = parseTags(form.tags);
    const next = current.includes(value)
      ? current.filter((tag) => tag !== value)
      : [...current, value];
    setForm((prev) => ({ ...prev, tags: next.join("、") }));
  };

  const handleSubmit = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const title = form.title.trim();
    const minutes = Number(form.minutes);
    if (!title) {
      setError("请填写本讲的标题");
      return;
    }
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setError("请填写正确的时长（分钟）");
      return;
    }
    const episode = Number(form.episode);
    if (!Number.isFinite(episode) || episode <= 0) {
      setError("请填写正确的集数");
      return;
    }
    const tags = parseTags(form.tags);
    onSubmit(
      {
        title,
        duration: Math.round(minutes * 60),
        tier: form.tier,
        seriesId: form.seriesId,
        episode: Math.round(episode),
        lecturer: form.lecturer.trim() || activeSeries?.lecturer || "未填写",
        owner: form.owner.trim() || "宣教部 · 陆知微",
        tags,
      },
      editing?.id,
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      title={editing ? "编辑编目信息" : "新增讲座素材"}
      description={
        editing
          ? "修改后将立即更新媒资库与知识体系中的关联。"
          : "仅创建演示记录；不会上传视频、转写或调用模型。"
      }
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostButton}>
            取消
          </button>
          <button type="submit" form="video-asset-form" className={primaryButton}>
            {editing ? "保存修改" : "确认入库"}
          </button>
        </>
      }
    >
      <form id="video-asset-form" onSubmit={handleSubmit} className="space-y-3.5">
        <Field label="本讲标题">
          <input
            type="text"
            value={form.title}
            onChange={(event) => updateField("title", event.target.value)}
            placeholder="例如：第六讲｜列鼎制度与身份等级"
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="所属系列" hint={activeSeries ? activeSeries.subtitle : undefined}>
            <div className="relative">
              <select
                value={form.seriesId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  const next = series.find((item) => item.id === nextId);
                  setError("");
                  setForm((prev) => ({
                    ...prev,
                    seriesId: nextId,
                    lecturer: next ? next.lecturer : prev.lecturer,
                    episode: editing ? prev.episode : nextEpisodeOf(nextId),
                  }));
                }}
                className={cn(selectClass, "appearance-none pr-9")}
              >
                {series.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </Field>
          <Field label="第几讲">
            <input
              type="number"
              min="1"
              step="1"
              value={form.episode}
              onChange={(event) => updateField("episode", event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="主讲人">
            <input
              type="text"
              value={form.lecturer}
              onChange={(event) => updateField("lecturer", event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="时长（分钟）">
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={form.minutes}
              onChange={(event) => updateField("minutes", event.target.value)}
              placeholder="例如：62"
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="权限等级" hint={tierMeta[form.tier].note}>
            <div className="relative">
              <select
                value={form.tier}
                onChange={(event) => updateField("tier", event.target.value as AssetTier)}
                className={cn(selectClass, "appearance-none pr-9")}
              >
                <option value="research">馆藏研究级</option>
                <option value="public">对外传播级</option>
                <option value="commercial">商业授权级</option>
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </Field>
          <Field label="编目负责人">
            <input
              type="text"
              value={form.owner}
              onChange={(event) => updateField("owner", event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="标准标签" hint="用顿号或逗号分隔；点击下方常用词可快速增减">
          <input
            type="text"
            value={form.tags}
            onChange={(event) => updateField("tags", event.target.value)}
            placeholder="商代晚期、青铜、礼制"
            className={inputClass}
          />
        </Field>

        <div className="flex flex-wrap gap-1.5">
          {tagSuggestions.map((tag) => {
            const active = selectedTags.has(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => toggleTag(tag)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors",
                  active
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:border-primary/35 hover:text-primary",
                )}
              >
                <i
                  aria-hidden="true"
                  className={`${active ? "ri-check-line" : "ri-add-line"} text-[11px] leading-none`}
                />
                {tag}
              </button>
            );
          })}
        </div>

        {error ? (
          <p
            role="alert"
            className="flex items-center gap-1.5 rounded border border-primary/35 bg-primary/10 px-3 py-2 text-xs text-primary"
          >
            <i aria-hidden="true" className="ri-error-warning-line text-sm leading-none" />
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
export default function VideoFormModal(props: VideoFormModalProps) {
  return props.open ? <VideoFormModalForm key={props.editing?.id ?? "new"} {...props} /> : null;
}
