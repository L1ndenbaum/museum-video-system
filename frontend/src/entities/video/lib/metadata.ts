import type { AssetTier, VideoStatus } from "../model/types";
export const statusMeta: Record<VideoStatus, { label: string; className: string; dot: string }> = {
  transcribing: {
    label: "转写中",
    className: "border-border bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
  pending: {
    label: "待审校",
    className: "border-notice/40 bg-notice/10 text-notice",
    dot: "bg-notice",
  },
  reviewing: {
    label: "审校中",
    className: "border-primary/35 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  published: {
    label: "已发布",
    className: "border-border bg-muted text-foreground",
    dot: "bg-muted-foreground",
  },
};

export const tierMeta: Record<
  AssetTier,
  { label: string; short: string; className: string; note: string }
> = {
  research: {
    label: "馆藏研究级",
    short: "研究级",
    className: "border-foreground bg-inverse text-inverse-foreground",
    note: "未公开母带与修复过程，仅授权账号可访问",
  },
  public: {
    label: "对外传播级",
    short: "传播级",
    className: "border-primary/35 bg-primary/10 text-primary",
    note: "成片与科普切片，可加水印对外分发",
  },
  commercial: {
    label: "商业授权级",
    short: "授权级",
    className: "border-notice/40 bg-notice/10 text-notice",
    note: "可供文创与媒体付费调用，授权链路留痕",
  },
};
