import type { KnowledgeDomain, PointStatus } from "../model/types";

export const pointStatusMeta: Record<
  PointStatus,
  { label: string; className: string; dot: string }
> = {
  draft: {
    label: "草稿",
    className: "border-background-300 bg-background-100 text-foreground-600",
    dot: "bg-foreground-400",
  },
  reviewing: {
    label: "待校验",
    className: "border-accent-300 bg-accent-50 text-accent-900",
    dot: "bg-accent-500",
  },
  verified: {
    label: "已入库",
    className: "border-primary-300 bg-primary-50 text-primary-700",
    dot: "bg-primary-500",
  },
};

export const domainTone: Record<
  KnowledgeDomain["tone"],
  { icon: string; bar: string; soft: string; text: string }
> = {
  primary: {
    icon: "bg-primary-50 text-primary-700",
    bar: "bg-primary-500",
    soft: "bg-primary-50 text-primary-800 border-primary-200",
    text: "text-primary-700",
  },
  accent: {
    icon: "bg-accent-50 text-accent-800",
    bar: "bg-accent-500",
    soft: "bg-accent-50 text-accent-900 border-accent-300",
    text: "text-accent-800",
  },
  secondary: {
    icon: "bg-secondary-50 text-secondary-700",
    bar: "bg-secondary-500",
    soft: "bg-secondary-50 text-secondary-800 border-secondary-200",
    text: "text-secondary-700",
  },
  foreground: {
    icon: "bg-background-100 text-foreground-700",
    bar: "bg-foreground-600",
    soft: "bg-background-100 text-foreground-800 border-background-300",
    text: "text-foreground-700",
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
