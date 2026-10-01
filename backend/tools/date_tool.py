"""Current date tool with a deterministic UTC reference."""

from datetime import datetime, timezone

from langchain.tools import tool


@tool
def current_date() -> str:
    """Return the current UTC date in ISO 8601 format (YYYY-MM-DD)."""
    return datetime.now(timezone.utc).date().isoformat()

