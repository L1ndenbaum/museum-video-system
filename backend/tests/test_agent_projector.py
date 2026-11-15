from pydantic_ai.messages import (
    FunctionToolCallEvent,
    FunctionToolResultEvent,
    ToolCallPart,
    ToolReturnPart,
)

from museum.shared.agent.projector import PydanticAIProjector


def test_function_tool_outside_qa_keeps_native_text_result_and_call_identity():
    projector = PydanticAIProjector()
    call = ToolCallPart("read_temperature", {"room": "A"}, tool_call_id="reading-1")
    (started,) = projector.project(FunctionToolCallEvent(call, args_valid=True))
    (finished,) = projector.project(
        FunctionToolResultEvent(
            ToolReturnPart("read_temperature", "21 °C", tool_call_id=call.tool_call_id)
        )
    )
    assert (started.item.name, started.item.arguments, started.item.status) == (
        "read_temperature",
        {"room": "A"},
        "running",
    )
    assert (finished.item.id, finished.item.tool_call_id) == (started.item.id, "reading-1")
    assert (finished.item.status, finished.item.result_text) == ("completed", "21 °C")
