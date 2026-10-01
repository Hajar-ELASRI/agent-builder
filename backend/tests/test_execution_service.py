"""Execution result normalization tests; no model provider is contacted."""

import unittest

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from pydantic import BaseModel

from services.execution_service import normalize_agent_result


class ExampleOutput(BaseModel):
    strategy: str
    channels: list[str]


class ExecutionServiceTests(unittest.TestCase):
    def test_prefers_structured_response_and_collects_unique_tools(self) -> None:
        state = {
            "messages": [
                HumanMessage(content="Calculate"),
                AIMessage(content="", tool_calls=[{"name": "calculator", "args": {"expression": "2+2"}, "id": "1", "type": "tool_call"}]),
                ToolMessage(content="4", tool_call_id="1", name="calculator"),
                AIMessage(content="Done"),
            ],
            "structured_response": ExampleOutput(strategy="Launch", channels=["social"]),
        }
        output, tools = normalize_agent_result(state)
        self.assertEqual(output, {"strategy": "Launch", "channels": ["social"]})
        self.assertEqual(tools, ["calculator"])

    def test_returns_last_final_ai_message_without_output_schema(self) -> None:
        output, tools = normalize_agent_result(
            {"messages": [HumanMessage(content="Hello"), AIMessage(content="Final answer")]}
        )
        self.assertEqual(output, "Final answer")
        self.assertEqual(tools, [])


if __name__ == "__main__":
    unittest.main()
