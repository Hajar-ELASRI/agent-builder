"""REST endpoints for persisted agent configurations."""

from time import perf_counter

from fastapi import APIRouter, Depends, HTTPException, Response, status
from google.genai.errors import APIError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from database import get_db
from models.agent import Agent
from models.agent_tool import AgentTool
from models.execution import AgentExecution
from schemas.agent import AgentCreate, AgentRead, AgentUpdate
from schemas.execution import AgentExecuteRequest, AgentExecuteResponse
from services.agent_factory import AgentConfigurationError, AgentInputError
from services.execution_service import AgentExecutionError, ExecutionService
from services.resource_service import ResourceService, get_resource_service
from services.execution_history_service import record_execution

router = APIRouter(prefix="/api/agents", tags=["agents"])


def provider_failure_message(error: Exception) -> str:
    """Give users an actionable message without exposing provider details or credentials."""
    current: BaseException | None = error
    while current is not None:
        if isinstance(current, APIError):
            if current.code == 503:
                return "Gemini is temporarily busy. Try again shortly."
            if current.code == 429:
                return "Gemini's rate limit or quota was reached. Check your quota or try later."
            if current.code in {401, 403}:
                return "Gemini rejected the API key. Check GEMINI_API_KEY in backend/.env."
            if current.code == 404:
                return "The configured Gemini model is unavailable for this API key."
            break
        current = current.__cause__ or current.__context__
    return "The model provider could not complete this execution"


def get_agent_or_404(agent_id: int, db: Session) -> Agent:
    agent = db.get(Agent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


@router.post("", response_model=AgentRead, status_code=status.HTTP_201_CREATED)
def create_agent(payload: AgentCreate, db: Session = Depends(get_db)) -> Agent:
    values = payload.model_dump(exclude={"tool_keys"})
    agent = Agent(
        **values,
        tool_selections=[AgentTool(tool_key=key) for key in payload.tool_keys],
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return agent


@router.get("", response_model=list[AgentRead])
def list_agents(db: Session = Depends(get_db)) -> list[Agent]:
    return list(db.scalars(select(Agent).order_by(Agent.created_at.desc(), Agent.id.desc())).all())


@router.get("/{agent_id}", response_model=AgentRead)
def read_agent(agent_id: int, db: Session = Depends(get_db)) -> Agent:
    return get_agent_or_404(agent_id, db)


@router.post("/{agent_id}/execute", response_model=AgentExecuteResponse)
def execute_agent(
    agent_id: int,
    payload: AgentExecuteRequest,
    db: Session = Depends(get_db),
) -> AgentExecuteResponse:
    agent = get_agent_or_404(agent_id, db)
    started_at = perf_counter()
    history_input = {"prompt": payload.prompt} if payload.prompt is not None else (payload.input_data or {})

    def record_failure(message: str) -> None:
        record_execution(
            db,
            agent_id=agent_id,
            input_data=history_input,
            status="failed",
            execution_time_ms=round((perf_counter() - started_at) * 1000, 2),
            error_message=message,
        )

    try:
        result = ExecutionService().execute(
            agent,
            input_data=payload.input_data,
            prompt=payload.prompt,
        )
    except AgentInputError as exc:
        record_failure(str(exc))
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except AgentConfigurationError as exc:
        record_failure(str(exc))
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except AgentExecutionError as exc:
        record_failure(str(exc))
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        safe_message = provider_failure_message(exc)
        record_failure(safe_message)
        raise HTTPException(
            status_code=502,
            detail=safe_message,
        ) from exc
    execution = record_execution(
        db,
        agent_id=agent_id,
        input_data=history_input,
        output_data=result.output,
        status="success",
        execution_time_ms=result.execution_time_ms,
        tools_used=result.tools_used,
    )
    return AgentExecuteResponse(
        output=result.output,
        execution_time_ms=result.execution_time_ms,
        tools_used=result.tools_used,
        execution_id=execution.id,
    )


@router.put("/{agent_id}", response_model=AgentRead)
def update_agent(agent_id: int, payload: AgentUpdate, db: Session = Depends(get_db)) -> Agent:
    agent = get_agent_or_404(agent_id, db)
    for key, value in payload.model_dump(exclude={"tool_keys"}).items():
        setattr(agent, key, value)
    agent.tool_selections = [AgentTool(tool_key=key) for key in payload.tool_keys]
    db.commit()
    db.refresh(agent)
    return agent


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_agent(
    agent_id: int,
    db: Session = Depends(get_db),
    resource_service: ResourceService = Depends(get_resource_service),
) -> Response:
    agent = get_agent_or_404(agent_id, db)
    resources = list(agent.resources)
    db.execute(delete(AgentExecution).where(AgentExecution.agent_id == agent_id))
    db.delete(agent)
    db.commit()
    for resource in resources:
        resource_service.delete_file(resource)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
