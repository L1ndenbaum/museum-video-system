import { useWorkspace } from "@/features/catalog-workspace";
import DemoPage from "./demo-page";
import LiveQuestions from "./live-questions";

export default function Page() {
  return useWorkspace().mode === "demo" ? <DemoPage /> : <LiveQuestions />;
}
