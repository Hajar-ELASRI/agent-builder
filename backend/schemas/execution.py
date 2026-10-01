"""API contracts for one immediate agent execution."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class AgentExecuteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    input_data: dict[str, Any] | None = Field(default=None, max_length=50)
    prompt: str | None = Field(default=None, max_length=20_000)

    @field_validator("prompt")
    @classmethod
    def normalize_prompt(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Prompt cannot be blank")
        return value

    @model_validator(mode="after")
    def select_execution_mode(self) -> "AgentExecuteRequest":
        if (self.input_data is None) == (self.prompt is None):
            raise ValueError("Send either prompt or input_data, but not both")
        return self


class AgentExecuteResponse(BaseModel):
    status: Literal["success"] = "success"
    output: Any
    execution_time_ms: float
    tools_used: list[str]
    execution_id: int


class AgentExecutionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_id: int
    input_data: dict[str, Any]
    output_data: Any | None
    status: Literal["success", "failed"]
    execution_time_ms: float
    tools_used: list[str]
    error_message: str | None
    created_at: datetime
