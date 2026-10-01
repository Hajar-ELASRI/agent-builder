"""Marketing return-on-ad-spend tool."""

from langchain.tools import tool


@tool
def calculate_roas(budget: float, revenue: float) -> float:
    """Calculate return on ad spend as revenue divided by advertising budget."""
    if budget <= 0:
        raise ValueError("Budget must be greater than zero")
    if revenue < 0:
        raise ValueError("Revenue cannot be negative")
    return round(revenue / budget, 4)

