"""Workspace-level dashboard metrics."""

from fastapi import APIRouter, Depends
from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from database import get_db
from models.agent import Agent
from models.agent_tool import AgentTool
from models.resource import Resource
from models.execution import AgentExecution
from schemas.dashboard import DashboardStats

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
def read_dashboard_stats(db: Session = Depends(get_db)) -> DashboardStats:
    total_agents = db.scalar(select(func.count(Agent.id))) or 0
    tools_used = db.scalar(select(func.count(distinct(AgentTool.tool_key)))) or 0
    resources = db.scalar(select(func.count(Resource.id))) or 0
    executions = db.scalar(select(func.count(AgentExecution.id))) or 0
    return DashboardStats(
        total_agents=total_agents,
        executions=executions,
        resources=resources,
        tools_used=tools_used,
    )
