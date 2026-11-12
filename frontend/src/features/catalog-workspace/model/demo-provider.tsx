import { useCallback, useState, type ReactNode } from "react";
import type { ActivityItem } from "@/entities/activity";
import { WorkspaceContext } from "./context";
import type { DemoSeed, WorkspaceValue } from "./contracts";
import { useFeedback } from "./use-feedback";
import { useDemoMedia } from "./use-demo-media";
import { useDemoKnowledge } from "./use-demo-knowledge";
import { useDemoApps } from "./use-demo-apps";
export function DemoWorkspaceProvider({ children, seed }: { children: ReactNode; seed: DemoSeed }) {
  const feedback = useFeedback();
  const [activity, setActivity] = useState<ActivityItem[]>(seed.activity);
  const pushActivity = useCallback(
    (action: string, target: string, icon: string) =>
      setActivity((prev) =>
        [
          { id: crypto.randomUUID(), actor: "演示用户", action, target, time: "刚刚", icon },
          ...prev,
        ].slice(0, 12),
      ),
    [],
  );
  const media = useDemoMedia(seed, feedback.notify, pushActivity);
  const knowledge = useDemoKnowledge(seed, media.setVideos, feedback.notify, pushActivity);
  const apps = useDemoApps(seed, feedback.notify, pushActivity);
  const deleteVideo = (id: string) => {
    media.deleteVideo(id);
    knowledge.removeVideoReferences(id);
  };
  const value: WorkspaceValue = {
    ...seed,
    ...feedback,
    ...media,
    ...knowledge,
    ...apps,
    deleteVideo,
    activity,
    mode: "demo",
  };
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
