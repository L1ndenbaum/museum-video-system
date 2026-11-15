from pydantic import BaseModel, ConfigDict


class ProtocolModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class AgentError(ProtocolModel):
    code: str
    message: str
