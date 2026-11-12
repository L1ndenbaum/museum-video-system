import { createContext, useContext } from "react";
import type { WorkspaceValue } from "./contracts";
export const WorkspaceContext = createContext<WorkspaceValue | null>(null);
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("工作台需要 WorkspaceProvider");
  return value;
}
