from typing import Self
from uuid import UUID

from pydantic import model_validator

from museum.shared.agent.base import ProtocolModel
from museum.shared.agent.turn import Turn


class Session(ProtocolModel):
    id: UUID
    turns: list[Turn]

    @model_validator(mode="after")
    def check_turn_ownership(self) -> Self:
        if any(turn.session_id != self.id for turn in self.turns):
            raise ValueError("轮次必须属于当前会话")
        return self
