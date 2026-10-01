"""Read-only catalog of approved LangChain tools."""

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

from tools.registry import list_tools

router = APIRouter(prefix="/api/tools", tags=["tools"])


class ToolRead(BaseModel):
    key: str
    name: str
    description: str
    input_schema: dict[str, Any]


@router.get("", response_model=list[ToolRead])
def read_tools() -> list[ToolRead]:
    return [
        ToolRead(
            key=registered_tool.name,
            name=registered_tool.name.replace("_", " ").title(),
            description=registered_tool.description,
            input_schema=registered_tool.args_schema.model_json_schema(),
        )
        for registered_tool in list_tools()
    ]
