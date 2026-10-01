"""Persisted agent configuration."""

from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Agent(Base):
    __tablename__ = "agents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    prompt_template: Mapped[str] = mapped_column(Text, nullable=False)
    input_schema: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    output_schema: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
    tool_selections: Mapped[list["AgentTool"]] = relationship(
        back_populates="agent", cascade="all, delete-orphan", lazy="selectin"
    )
    resources: Mapped[list["Resource"]] = relationship(
        back_populates="agent", cascade="all, delete-orphan", lazy="selectin"
    )
    external_apis: Mapped[list["ExternalAPI"]] = relationship(
        back_populates="agent", cascade="all, delete-orphan", lazy="selectin"
    )
    executions: Mapped[list["AgentExecution"]] = relationship(
        back_populates="agent",
        cascade="all, delete-orphan",
        lazy="raise",
        passive_deletes=True,
    )

    @property
    def tool_keys(self) -> list[str]:
        return [selection.tool_key for selection in self.tool_selections]


from models.agent_tool import AgentTool  # noqa: E402 - resolves the relationship after Agent
from models.resource import Resource  # noqa: E402 - resolves the relationship after Agent
from models.external_api import ExternalAPI  # noqa: E402 - resolves the relationship after Agent
from models.execution import AgentExecution  # noqa: E402 - resolves the relationship after Agent
