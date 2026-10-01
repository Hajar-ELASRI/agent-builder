"""Manage the external REST connections attached to agents."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import get_db
from models.agent import Agent
from models.external_api import ExternalAPI
from schemas.external_api import ExternalAPICreate, ExternalAPIRead

router = APIRouter(prefix="/api/agents/{agent_id}/apis", tags=["external APIs"])


def agent_or_404(agent_id: int, db: Session) -> Agent:
    agent = db.get(Agent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


@router.post("", response_model=ExternalAPIRead, status_code=status.HTTP_201_CREATED)
def create_external_api(
    agent_id: int,
    payload: ExternalAPICreate,
    db: Session = Depends(get_db),
) -> ExternalAPI:
    agent_or_404(agent_id, db)
    config = ExternalAPI(agent_id=agent_id, **payload.model_dump())
    db.add(config)
    db.commit()
    db.refresh(config)
    return config


@router.get("", response_model=list[ExternalAPIRead])
def list_external_apis(agent_id: int, db: Session = Depends(get_db)) -> list[ExternalAPI]:
    agent_or_404(agent_id, db)
    query = select(ExternalAPI).where(ExternalAPI.agent_id == agent_id).order_by(ExternalAPI.id)
    return list(db.scalars(query).all())


@router.delete("/{api_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_external_api(agent_id: int, api_id: int, db: Session = Depends(get_db)) -> Response:
    config = db.scalar(
        select(ExternalAPI).where(
            ExternalAPI.id == api_id,
            ExternalAPI.agent_id == agent_id,
        )
    )
    if config is None:
        raise HTTPException(status_code=404, detail="External API not found")
    db.delete(config)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
