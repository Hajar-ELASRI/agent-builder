"""Validation contracts for controlled external API connections."""

import re
import ipaddress
from datetime import datetime
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ENV_NAME = re.compile(r"^[A-Z_][A-Z0-9_]*$")
HEADER_NAME = re.compile(r"^[!#$%&'*+.^_`|~0-9A-Za-z-]+$")
SENSITIVE_HEADERS = {"authorization", "proxy-authorization", "x-api-key", "api-key", "cookie", "set-cookie"}
FORBIDDEN_HEADERS = {"host", "content-length", "transfer-encoding"}


class ExternalAPIBase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)
    base_url: str = Field(min_length=1, max_length=500)
    endpoint: str = Field(min_length=1, max_length=500)
    method: Literal["GET", "POST"] = "GET"
    headers: dict[str, str] = Field(default_factory=dict, max_length=30)
    query_params: dict[str, str] = Field(default_factory=dict, max_length=50)
    auth_type: Literal["none", "bearer", "api_key"] = "none"
    secret_env_var: str | None = Field(default=None, max_length=120)
    auth_header: str | None = Field(default=None, max_length=120)

    @field_validator("name", "description", mode="before")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("base_url")
    @classmethod
    def validate_base_url(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        parsed = urlsplit(value)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("Base URL must be an absolute HTTP or HTTPS URL")
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError("Base URL cannot contain credentials, query parameters, or fragments")
        if parsed.hostname == "localhost" or parsed.hostname.endswith(".localhost"):
            raise ValueError("Base URL must target a public host")
        try:
            address = ipaddress.ip_address(parsed.hostname)
        except ValueError:
            address = None
        if address is not None and not address.is_global:
            raise ValueError("Base URL must target a public address")
        return value

    @field_validator("endpoint")
    @classmethod
    def validate_endpoint(cls, value: str) -> str:
        value = value.strip()
        if not value.startswith("/") or "://" in value or "?" in value or "#" in value:
            raise ValueError("Endpoint must be a path starting with /; configure query parameters separately")
        return value

    @field_validator("headers")
    @classmethod
    def validate_headers(cls, value: dict[str, str]) -> dict[str, str]:
        for name, header_value in value.items():
            lowered = name.lower()
            if not HEADER_NAME.fullmatch(name) or lowered in FORBIDDEN_HEADERS:
                raise ValueError(f"Header is not allowed: {name}")
            if lowered in SENSITIVE_HEADERS:
                raise ValueError(f"Store {name} through backend authentication settings, not public headers")
            if "\r" in header_value or "\n" in header_value:
                raise ValueError(f"Header value is not allowed: {name}")
        return value

    @model_validator(mode="after")
    def validate_authentication(self) -> "ExternalAPIBase":
        if self.auth_type == "none":
            self.secret_env_var = None
            self.auth_header = None
            return self
        if not self.secret_env_var or not ENV_NAME.fullmatch(self.secret_env_var):
            raise ValueError("Authentication requires an uppercase backend environment variable name")
        if self.auth_type == "bearer":
            self.auth_header = "Authorization"
        elif (
            not self.auth_header
            or not HEADER_NAME.fullmatch(self.auth_header)
            or self.auth_header.lower() in FORBIDDEN_HEADERS
        ):
            raise ValueError("API key authentication requires a valid header name")
        return self


class ExternalAPICreate(ExternalAPIBase):
    pass


class ExternalAPIRead(ExternalAPIBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_id: int
    created_at: datetime
