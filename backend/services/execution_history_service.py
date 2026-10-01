"""Persistence operations for the agent execution journal."""

from typing import Any, Literal

from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session

from models.execution import AgentExecution


def record_execution(
    db: Session,
    *,
    agent_id: int,
    input_data: dict[str, Any],
    status: Literal["success", "failed"],
    execution_time_ms: float,
    output_data: Any | None = None,
    tools_used: list[str] | None = None,
    error_message: str | None = None,
) -> AgentExecution:
    execution = AgentExecution(
        agent_id=agent_id,
        input_data=jsonable_encoder(input_data),
        output_data=jsonable_encoder(output_data) if output_data is not None else None,
        status=status,
        execution_time_ms=execution_time_ms,
        tools_used=tools_used or [],
        error_message=error_message,
    )
    db.add(execution)
    db.commit()
    db.refresh(execution)
    return execution
