import { useWorkspace } from "@/features/catalog-workspace";
import DemoPage from "./demo-page";
import LiveSearch from "./live-search";

export default function Page() {
  return useWorkspace().mode === "demo" ? <DemoPage /> : <LiveSearch />;
}
