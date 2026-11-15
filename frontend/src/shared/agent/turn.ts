import type { SseMessage } from "@stellarmesh/sdk";
import type {
  AgentReasoning,
  ItemDelta,
  TurnCompleted,
  TurnFailed,
  TurnStarted,
} from "@/shared/api/generated";

type TextItem = { id: string; kind: "agent_message"; status: "draft" | "completed"; text: string };
type StreamItem = TextItem | AgentReasoning | { id: string; kind: "tool_call" };
type Frame<Item> = {
  version: number;
  turn_id: string;
  sequence: number;
  event:
    | TurnStarted
    | TurnCompleted
    | TurnFailed
    | ItemDelta
    | { type: "item_updated"; item: Item };
};

export type Turn<Item> = {
  question: string;
  items: Item[];
  status: "running" | "completed" | "failed" | "stopped" | "interrupted";
  error?: string;
};

export async function* readTurn<Item extends StreamItem>(
  stream: AsyncIterable<SseMessage>,
  decode: (data: string) => Frame<Item>,
): AsyncGenerator<Turn<Item>> {
  let turn: Turn<Item> = { question: "", items: [], status: "running" };
  let sequence = 0;
  let turnId: string | undefined;
  for await (const frame of stream) {
    if (frame.event !== "turn_event") continue;
    const { version, turn_id, sequence: next, event } = decode(frame.data);
    if (
      version !== 2 ||
      !turn_id ||
      (turnId && turnId !== turn_id) ||
      !Number.isSafeInteger(next) ||
      next < 1
    ) {
      throw new Error("问答协议无效，请重新提问。");
    }
    if (next <= sequence) continue;
    if (next !== sequence + 1 || (sequence === 0) !== (event.type === "turn_started")) {
      throw new Error("问答事件不完整，请重新提问。");
    }
    sequence = next;
    turnId = turn_id;
    switch (event.type) {
      case "turn_started":
        turn = { ...turn, question: event.user.text };
        break;
      case "item_updated": {
        const { item } = event;
        const index = turn.items.findIndex((value) => value.id === item.id);
        turn = {
          ...turn,
          items:
            index < 0
              ? [...turn.items, item]
              : turn.items.map((old, i) => (i === index ? item : old)),
        };
        break;
      }
      case "item_delta": {
        const index = turn.items.findIndex((value) => value.id === event.item_id);
        const item = turn.items[index];
        if (!item || item.kind === "tool_call" || item.status !== "draft") {
          throw new Error("消息增量无法应用，请重新提问。");
        }
        turn = {
          ...turn,
          items: turn.items.map((old, i) =>
            i === index ? { ...item, text: item.text + event.text } : old,
          ),
        };
        break;
      }
      case "turn_completed":
        yield { ...turn, status: "completed" };
        return;
      case "turn_failed":
        yield { ...turn, status: "failed", error: event.message };
        return;
      default:
        throw new Error("收到不支持的问答事件，请刷新页面。");
    }
    yield turn;
  }
  throw new Error("连接已中断，请重新提问。");
}
