"""Dashboard summary returned to the frontend."""

from pydantic import BaseModel


class DashboardStats(BaseModel):
    total_agents: int
    executions: int
    resources: int
    tools_used: int
