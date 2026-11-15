import type { SseMessage } from "@stellarmesh/sdk";
import type { Turn, TurnEvent } from "@/shared/api/generated";

export async function* readTurn(stream: AsyncIterable<SseMessage>): AsyncGenerator<Turn> {
  let turn: Turn | undefined;
  let sequence = 0;
  for await (const frame of stream) {
    if (frame.event !== "turn_event") continue;
    const { version, turn_id, sequence: next, event } = JSON.parse(frame.data) as TurnEvent;
    if (
      version !== 4 ||
      !turn_id ||
      (turn && turn.id !== turn_id) ||
      !Number.isSafeInteger(next) ||
      next < 1
    ) {
      throw new Error("问答协议无效，请重新提问。");
    }
    if (next <= sequence) continue;
    if (event.type === "turn_snapshot" && next === sequence + 1) {
      if (event.turn.id !== turn_id || event.turn.version !== version || !event.turn.session_id)
        throw new Error("问答快照无效，请刷新页面。");
      yield event.turn;
      return;
    }
    if (next !== sequence + 1 || (sequence === 0) !== (event.type === "turn_started")) {
      throw new Error("问答事件不完整，请重新提问。");
    }
    sequence = next;
    if (event.type === "turn_started") {
      turn = event.turn;
      if (
        turn.version !== version ||
        turn.id !== turn_id ||
        !turn.session_id ||
        turn.status !== "running" ||
        turn.items.length !== 0
      ) {
        throw new Error("问答轮次无效，请重新提问。");
      }
      continue;
    }
    if (
      !turn ||
      (!turn.items.length && !(event.type === "item_updated" && event.item.kind === "user_message"))
    ) {
      throw new Error("缺少本轮问题，请重新提问。");
    }
    switch (event.type) {
      case "item_updated": {
        const { item } = event;
        const index = turn.items.findIndex((value) => value.id === item.id);
        if (
          (index >= 0 && turn.items[index].kind !== item.kind) ||
          (index < 0 && item.kind === "user_message" && turn.items.length > 0)
        ) {
          throw new Error("问答消息无效，请重新提问。");
        }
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
        if (
          !item ||
          (item.kind !== "reasoning" && item.kind !== "agent_message") ||
          item.status !== "draft"
        ) {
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
        yield { ...turn, status: "failed", error: { code: event.code, message: event.message } };
        return;
      default:
        throw new Error("收到不支持的问答事件，请刷新页面。");
    }
    yield turn;
  }
  throw new Error("连接已中断，请重新提问。");
}
