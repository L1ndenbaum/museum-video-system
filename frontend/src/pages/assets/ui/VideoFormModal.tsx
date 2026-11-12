import { useState } from "react";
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
import { tierMeta } from "@/entities/video";

type VideoFormModalProps = {
  open: boolean;
  editing: Video | null;
  onClose: () => void;
  onSubmit: (values: NewVideoInput, editingId?: string) => void;
};

function VideoFormModalForm({ open, editing, onClose, onSubmit }: VideoFormModalProps) {
  const { series, tagDimensions } = useWorkspace();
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
          seriesId: series[0]?.id ?? "",
          episode: "1",
          lecturer: series[0]?.lecturer ?? "",
          owner: "宣教部 · 陆知微",
          tags: "",
        },
  );
  const [error, setError] = useState("");

  const activeSeries = series.find((item) => item.id === form.seriesId);
  const tagSuggestions = tagDimensions.flatMap((dimension) => dimension.values).slice(0, 8);

  const appendTag = (value: string) => {
    const current = form.tags
      .split(/[、,，\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (current.includes(value)) return;
    setForm((prev) => ({ ...prev, tags: [...current, value].join("、") }));
  };

  const handleSubmit = () => {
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
    const tags = form.tags
      .split(/[、,，\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);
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
          <button type="button" onClick={handleSubmit} className={primaryButton}>
            {editing ? "保存修改" : "确认入库"}
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="本讲标题">
          <input
            type="text"
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            placeholder="例如：第六讲｜列鼎制度与身份等级"
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="所属系列" hint={activeSeries ? activeSeries.subtitle : undefined}>
            <select
              value={form.seriesId}
              onChange={(event) => {
                const next = series.find((item) => item.id === event.target.value);
                setForm((prev) => ({
                  ...prev,
                  seriesId: event.target.value,
                  lecturer: next ? next.lecturer : prev.lecturer,
                }));
              }}
              className={selectClass}
            >
              {series.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="第几讲">
            <input
              type="number"
              min="1"
              step="1"
              value={form.episode}
              onChange={(event) => setForm((prev) => ({ ...prev, episode: event.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="主讲人">
            <input
              type="text"
              value={form.lecturer}
              onChange={(event) => setForm((prev) => ({ ...prev, lecturer: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="时长（分钟）">
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={form.minutes}
              onChange={(event) => setForm((prev) => ({ ...prev, minutes: event.target.value }))}
              placeholder="例如：62"
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="权限等级" hint={tierMeta[form.tier].note}>
            <select
              value={form.tier}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, tier: event.target.value as AssetTier }))
              }
              className={selectClass}
            >
              <option value="research">馆藏研究级</option>
              <option value="public">对外传播级</option>
              <option value="commercial">商业授权级</option>
            </select>
          </Field>
          <Field label="编目负责人">
            <input
              type="text"
              value={form.owner}
              onChange={(event) => setForm((prev) => ({ ...prev, owner: event.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="标准标签" hint="用顿号或逗号分隔；建议从标准词表中选择，避免同义词泛滥">
          <input
            type="text"
            value={form.tags}
            onChange={(event) => setForm((prev) => ({ ...prev, tags: event.target.value }))}
            placeholder="商代晚期、青铜、礼制"
            className={inputClass}
          />
        </Field>

        <div className="flex flex-wrap gap-1.5">
          {tagSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => appendTag(tag)}
              className="cursor-pointer whitespace-nowrap rounded border border-foreground-950/15 bg-background-50 px-2 py-0.5 text-[11px] text-foreground-600 transition-colors hover:border-primary-300 hover:text-primary-700"
            >
              + {tag}
            </button>
          ))}
        </div>

        {error ? (
          <p className="rounded-lg border border-secondary-300 bg-secondary-50 px-3 py-2 text-xs text-secondary-700">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
export default function VideoFormModal(props: VideoFormModalProps) {
  return props.open ? <VideoFormModalForm key={props.editing?.id ?? "new"} {...props} /> : null;
}
