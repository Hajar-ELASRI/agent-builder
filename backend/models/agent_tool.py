"""Selection of registry tools allowed for a saved agent."""

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


class AgentTool(Base):
    __tablename__ = "agent_tools"

    agent_id: Mapped[int] = mapped_column(
        ForeignKey("agents.id", ondelete="CASCADE"), primary_key=True
    )
    tool_key: Mapped[str] = mapped_column(String(80), primary_key=True)

    agent = relationship("Agent", back_populates="tool_selections")
