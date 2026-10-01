"""Public request and response contracts for agent configuration."""

import re
from datetime import datetime
from string import Formatter
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from tools.registry import has_tool
from schemas.resource import ResourceRead
from schemas.external_api import ExternalAPIRead

FIELD_NAME_PATTERN = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")


class InputField(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)
    type: Literal["string", "number", "boolean", "text"]
    description: str = Field(default="", max_length=500)
    required: bool = True

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        if not FIELD_NAME_PATTERN.fullmatch(value):
            raise ValueError("Use letters, numbers and underscores; start with a letter or underscore")
        return value


class OutputField(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)
    type: Literal["string", "number", "boolean", "list", "object"]
    description: str = Field(default="", max_length=500)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        if not FIELD_NAME_PATTERN.fullmatch(value):
            raise ValueError("Use letters, numbers and underscores; start with a letter or underscore")
        return value


class AgentBase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    role: str = Field(min_length=1, max_length=8000)
    prompt_template: str = Field(min_length=1, max_length=20000)
    input_schema: list[InputField] = Field(min_length=1, max_length=30)
    output_schema: list[OutputField] = Field(default_factory=list, max_length=30)
    tool_keys: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("name", "role", "prompt_template")
    @classmethod
    def reject_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @model_validator(mode="after")
    def validate_configuration(self) -> "AgentBase":
        input_names = [field.name for field in self.input_schema]
        output_names = [field.name for field in self.output_schema]
        if len(input_names) != len(set(input_names)):
            raise ValueError("Input field names must be unique")
        if len(output_names) != len(set(output_names)):
            raise ValueError("Output field names must be unique")
        if len(self.tool_keys) != len(set(self.tool_keys)):
            raise ValueError("Tool keys must be unique")
        unknown_tools = sorted(key for key in self.tool_keys if not has_tool(key))
        if unknown_tools:
            raise ValueError(f"Unknown tools: {', '.join(unknown_tools)}")

        try:
            variables = set()
            for _, field_name, format_spec, conversion in Formatter().parse(self.prompt_template):
                if field_name is None:
                    continue
                if format_spec or conversion:
                    raise ValueError("Use simple placeholders such as {product}; formatting is not supported")
                variables.add(field_name)
        except ValueError as exc:
            raise ValueError(f"Invalid prompt template: {exc}") from exc

        invalid = sorted(variable for variable in variables if not FIELD_NAME_PATTERN.fullmatch(variable))
        if invalid:
            raise ValueError(f"Prompt variables must be simple input names: {', '.join(invalid)}")
        missing = sorted(variables - set(input_names))
        if missing:
            raise ValueError(f"Prompt variables without input fields: {', '.join(missing)}")
        return self


class AgentCreate(AgentBase):
    pass


class AgentUpdate(AgentBase):
    """PUT replaces the whole configuration, so the same fields are required."""


class AgentRead(AgentBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime
    resources: list[ResourceRead] = Field(default_factory=list)
    external_apis: list[ExternalAPIRead] = Field(default_factory=list)
