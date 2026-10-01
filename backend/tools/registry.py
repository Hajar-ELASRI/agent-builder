"""Allow-list of LangChain tools that agents may use."""

from langchain_core.tools import BaseTool

from tools.calculator import calculator
from tools.date_tool import current_date
from tools.roas import calculate_roas
from tools.text_statistics import text_statistics

_TOOLS: dict[str, BaseTool] = {
    calculator.name: calculator,
    calculate_roas.name: calculate_roas,
    current_date.name: current_date,
    text_statistics.name: text_statistics,
}


def list_tools() -> list[BaseTool]:
    """Return the controlled catalog in a stable display order."""
    return list(_TOOLS.values())


def get_tools(tool_keys: list[str]) -> list[BaseTool]:
    """Resolve saved keys to executable tools and reject unknown keys."""
    unknown = sorted(set(tool_keys) - _TOOLS.keys())
    if unknown:
        raise ValueError(f"Unknown tools: {', '.join(unknown)}")
    return [_TOOLS[key] for key in tool_keys]


def has_tool(tool_key: str) -> bool:
    return tool_key in _TOOLS

