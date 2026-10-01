"""Execute a dynamically built agent and normalize its LangChain result."""

from dataclasses import dataclass
from time import perf_counter
from typing import Any

from langchain_core.messages import AIMessage
from pydantic import BaseModel

from models.agent import Agent
from services.agent_factory import AgentFactory


class AgentExecutionError(RuntimeError):
    """The model provider or agent graph failed during execution."""


@dataclass(slots=True)
class ExecutionResult:
    output: Any
    execution_time_ms: float
    tools_used: list[str]


def _tools_used(messages: list[Any]) -> list[str]:
    names: list[str] = []
    for message in messages:
        for call in getattr(message, "tool_calls", []) or []:
            name = call.get("name")
            if name and name not in names:
                names.append(name)
    return names


def _plain_output(messages: list[Any]) -> Any:
    for message in reversed(messages):
        if isinstance(message, AIMessage) and not message.tool_calls:
            text = message.text
            return text if text else message.content
    raise AgentExecutionError("The agent completed without a final response")


def normalize_agent_result(state: dict[str, Any]) -> tuple[Any, list[str]]:
    """Extract structured output, final text, and invoked tools from graph state."""
    messages = state.get("messages", [])
    structured = state.get("structured_response")
    if isinstance(structured, BaseModel):
        output: Any = structured.model_dump(mode="json")
    elif structured is not None:
        output = structured
    else:
        output = _plain_output(messages)
    return output, _tools_used(messages)


class ExecutionService:
    def __init__(self, factory: AgentFactory | None = None) -> None:
        self._factory = factory or AgentFactory()

    def execute(
        self,
        agent: Agent,
        input_data: dict[str, Any] | None = None,
        prompt: str | None = None,
    ) -> ExecutionResult:
        built_agent = self._factory.build(agent)
        started_at = perf_counter()
        try:
            state = (
                built_agent.invoke_prompt(prompt)
                if prompt is not None
                else built_agent.invoke(input_data or {})
            )
            output, tools_used = normalize_agent_result(state)
            if prompt is not None and built_agent.output_model is None and isinstance(output, str):
                output = {"response": output}
        except Exception:
            # Keep provider details out of API responses; routers map this to a safe error.
            raise
        elapsed = round((perf_counter() - started_at) * 1000, 2)
        return ExecutionResult(
            output=output,
            execution_time_ms=elapsed,
            tools_used=tools_used,
        )
