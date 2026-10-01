"""Tests for workspace dashboard aggregates."""

import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from database import Base
from models.agent import Agent
from models.agent_tool import AgentTool
from routers.dashboard import read_dashboard_stats


def configured_agent(name: str, *tool_keys: str) -> Agent:
    return Agent(
        name=name,
        description=None,
        role="You are a test agent.",
        prompt_template="Handle {topic}.",
        input_schema=[{"name": "topic", "type": "string", "description": "", "required": True}],
        output_schema=[],
        tool_selections=[AgentTool(tool_key=key) for key in tool_keys],
    )


class DashboardStatsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)

    def tearDown(self) -> None:
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_counts_agents_and_distinct_selected_tools(self) -> None:
        with Session(self.engine) as session:
            session.add_all([
                configured_agent("First", "calculator", "current_date"),
                configured_agent("Second", "calculator"),
            ])
            session.commit()

            stats = read_dashboard_stats(session)

        self.assertEqual(stats.total_agents, 2)
        self.assertEqual(stats.tools_used, 2)
        self.assertEqual(stats.executions, 0)
        self.assertEqual(stats.resources, 0)


if __name__ == "__main__":
    unittest.main()
