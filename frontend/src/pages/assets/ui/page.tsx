import { useWorkspace } from "@/features/catalog-workspace";
import DemoAssets from "./demo-page";
import LiveAssets from "./live-assets";
export default function AssetsPage() {
  return useWorkspace().mode === "demo" ? <DemoAssets /> : <LiveAssets />;
}
