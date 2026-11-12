import type { ReactNode } from "react";
import { DemoWorkspaceProvider } from "@/features/catalog-workspace/demo";
import {
  videos,
  slices,
  series,
  tagDimensions,
  apps,
  apiKeys,
  activityFeed,
  transcripts,
  storageUsage,
} from "../demo/data/workspace";
import { knowledgeDomains, knowledgeTopics, knowledgePoints } from "../demo/data/knowledge";
import { videoCatalogs } from "../demo/data/catalog";
const seed = {
  videos,
  slices,
  series,
  tagDimensions,
  apps,
  apiKeys,
  activity: activityFeed,
  transcripts,
  storage: storageUsage,
  domains: knowledgeDomains,
  topics: knowledgeTopics,
  points: knowledgePoints,
  catalogs: videoCatalogs,
};
export default function DemoProvider({ children }: { children: ReactNode }) {
  return <DemoWorkspaceProvider seed={seed}>{children}</DemoWorkspaceProvider>;
}
