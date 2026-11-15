import type { SseMessage } from "@stellarmesh/sdk";
import type { ItemDelta, TurnCompleted, TurnFailed, TurnStarted } from "@/shared/api/generated";

type Tool = { id: string; kind: "tool_call" };
type Paragraph = { text: string };
type Message<P> = {
  id: string;
  kind: "agent_message";
  status: "draft" | "completed";
  paragraphs: P[];
};
type Item<T, P> = T | Message<P>;
type Frame<T, P> = {
  version: number;
  turn_id: string;
  sequence: number;
  event:
    | TurnStarted
    | TurnCompleted
    | TurnFailed
    | ItemDelta
    | { type: "item_updated"; item: Item<T, P> };
};

export type Turn<T, P> = {
  question: string;
  items: Item<T, P>[];
  status: "running" | "completed" | "failed" | "stopped" | "interrupted";
  error?: string;
};

export async function* readTurn<T extends Tool, P extends Paragraph>(
  stream: AsyncIterable<SseMessage>,
  decode: (data: string) => Frame<T, P>,
  draftParagraph: (text: string) => P,
): AsyncGenerator<Turn<T, P>> {
  let turn: Turn<T, P> = { question: "", items: [], status: "running" };
  let sequence = 0;
  let turnId: string | undefined;
  for await (const frame of stream) {
    if (frame.event !== "turn_event") continue;
    const { version, turn_id, sequence: next, event } = decode(frame.data);
    if (
      version !== 1 ||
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
        const i = event.paragraph_index;
        if (
          item?.kind !== "agent_message" ||
          item.status !== "draft" ||
          !Number.isSafeInteger(i) ||
          i < 0 ||
          i > item.paragraphs.length
        ) {
          throw new Error("回答增量无法应用，请重新提问。");
        }
        const paragraphs = [...item.paragraphs];
        paragraphs[i] = draftParagraph((paragraphs[i]?.text ?? "") + event.text);
        turn = {
          ...turn,
          items: turn.items.map((old, i) => (i === index ? { ...item, paragraphs } : old)),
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
