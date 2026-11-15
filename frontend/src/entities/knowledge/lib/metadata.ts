import type { KnowledgeDomain, PointStatus } from "../model/types";

export const pointStatusMeta: Record<
  PointStatus,
  { label: string; className: string; dot: string }
> = {
  draft: {
    label: "草稿",
    className: "border-border bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
  reviewing: {
    label: "待校验",
    className: "border-notice/40 bg-notice/10 text-notice",
    dot: "bg-notice",
  },
  verified: {
    label: "已入库",
    className: "border-primary/35 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
};

export const domainTone: Record<
  KnowledgeDomain["tone"],
  { icon: string; bar: string; soft: string; text: string }
> = {
  primary: {
    icon: "bg-primary/10 text-primary",
    bar: "bg-primary",
    soft: "bg-primary/10 text-primary border-primary/35",
    text: "text-primary",
  },
  accent: {
    icon: "bg-notice/10 text-notice",
    bar: "bg-notice",
    soft: "bg-notice/10 text-notice border-notice/40",
    text: "text-notice",
  },
  secondary: {
    icon: "bg-muted text-muted-foreground",
    bar: "bg-muted-foreground",
    soft: "bg-muted text-muted-foreground border-border",
    text: "text-muted-foreground",
  },
  foreground: {
    icon: "bg-muted text-foreground",
    bar: "bg-muted-foreground",
    soft: "bg-muted text-foreground border-border",
    text: "text-foreground",
  },
};

export const pointTypeList: { value: string; label: string }[] = [
  { value: "概念", label: "概念" },
  { value: "工艺", label: "工艺" },
  { value: "制度", label: "制度" },
  { value: "方法", label: "方法" },
  { value: "事件", label: "事件" },
  { value: "人物", label: "人物" },
];
