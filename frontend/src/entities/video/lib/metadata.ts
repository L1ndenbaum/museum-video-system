import type { AssetTier, VideoStatus } from "../model/types";
export const statusMeta: Record<VideoStatus, { label: string; className: string; dot: string }> = {
  transcribing: {
    label: "转写中",
    className: "border-secondary-200 bg-secondary-50 text-secondary-700",
    dot: "bg-secondary-500",
  },
  pending: {
    label: "待审校",
    className: "border-accent-300 bg-accent-50 text-accent-900",
    dot: "bg-accent-500",
  },
  reviewing: {
    label: "审校中",
    className: "border-primary-300 bg-primary-50 text-primary-700",
    dot: "bg-primary-500",
  },
  published: {
    label: "已发布",
    className: "border-background-300 bg-background-100 text-foreground-700",
    dot: "bg-foreground-400",
  },
};

export const tierMeta: Record<
  AssetTier,
  { label: string; short: string; className: string; note: string }
> = {
  research: {
    label: "馆藏研究级",
    short: "研究级",
    className: "border-foreground-800 bg-foreground-900 text-background-50",
    note: "未公开母带与修复过程，仅授权账号可访问",
  },
  public: {
    label: "对外传播级",
    short: "传播级",
    className: "border-primary-200 bg-primary-50 text-primary-700",
    note: "成片与科普切片，可加水印对外分发",
  },
  commercial: {
    label: "商业授权级",
    short: "授权级",
    className: "border-accent-300 bg-accent-100 text-accent-900",
    note: "可供文创与媒体付费调用，授权链路留痕",
  },
};
