import type { ReactNode } from "react";
import { WorkspaceContext } from "./context";
import type { WorkspaceValue } from "./contracts";
import { useFeedback } from "./use-feedback";
export function LiveWorkspaceProvider({ children }: { children: ReactNode }) {
  const feedback = useFeedback();
  const unavailable = () => feedback.notify("此功能尚未开放，可进入演示工作台体验界面。", "info");
  // 未接入的领域保持空态，不把演示数据或页面内修改伪装为服务端结果。
  const value: WorkspaceValue = {
    mode: "live",
    videos: [],
    slices: [],
    series: [],
    tagDimensions: [],
    domains: [],
    topics: [],
    points: [],
    apps: [],
    apiKeys: [],
    activity: [],
    transcripts: {},
    catalogs: {},
    summaryConfirmed: {},
    storage: {
      usedGb: 0,
      totalGb: 0,
      transcribeMinutes: 0,
      transcribeQuota: 0,
      monthlyTransfer: "—",
    },
    ...feedback,
    confirmSummary: unavailable,
    setVideoTags: unavailable,
    addVideo: unavailable,
    updateVideo: unavailable,
    deleteVideo: unavailable,
    addSlice: unavailable,
    deleteSlice: unavailable,
    addPoint: unavailable,
    updatePoint: unavailable,
    setPointStatus: unavailable,
    linkRef: unavailable,
    removeRef: unavailable,
    updateLineText: unavailable,
    confirmCorrections: unavailable,
    toggleApp: unavailable,
    regenerateKey: unavailable,
  };
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
