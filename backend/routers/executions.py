"""Read the execution journal globally or for one agent."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import get_db
from models.execution import AgentExecution
from schemas.execution import AgentExecutionRead

router = APIRouter(prefix="/api/executions", tags=["executions"])


@router.get("", response_model=list[AgentExecutionRead])
def list_executions(
    agent_id: int | None = None,
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
) -> list[AgentExecution]:
    query = select(AgentExecution).order_by(
        AgentExecution.created_at.desc(), AgentExecution.id.desc()
    )
    if agent_id is not None:
        query = query.where(AgentExecution.agent_id == agent_id)
    return list(db.scalars(query.limit(limit)).all())
