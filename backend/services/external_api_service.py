"""Convert saved REST configurations into guarded LangChain tools."""

import ipaddress
import json
import os
import re
import socket
from typing import Any
from urllib.parse import urlsplit

import httpx
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from models.external_api import ExternalAPI

REQUEST_TIMEOUT_SECONDS = 10.0
MAX_RESPONSE_CHARS = 20_000


class ExternalAPIError(RuntimeError):
    """An external connection could not be configured or called safely."""


class ExternalAPIInput(BaseModel):
    parameters: dict[str, Any] = Field(
        default_factory=dict,
        description="Runtime query parameters for GET, or the JSON request body for POST.",
    )


def validate_public_destination(url: str) -> None:
    """Reject loopback, private, link-local, and otherwise non-public targets."""
    parsed = urlsplit(url)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username
        or parsed.password
    ):
        raise ExternalAPIError("External API URL must use HTTP or HTTPS")
    try:
        addresses = socket.getaddrinfo(parsed.hostname, parsed.port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise ExternalAPIError("External API hostname could not be resolved") from exc
    if not addresses:
        raise ExternalAPIError("External API hostname did not resolve")
    for address in addresses:
        ip = ipaddress.ip_address(address[4][0])
        if not ip.is_global:
            raise ExternalAPIError("External API must resolve only to public network addresses")


def _request_headers(config: ExternalAPI) -> dict[str, str]:
    headers = dict(config.headers or {})
    if config.auth_type == "none":
        return headers
    secret = os.getenv(config.secret_env_var or "")
    if not secret:
        raise ExternalAPIError(
            f"Backend environment variable {config.secret_env_var} is not configured"
        )
    if config.auth_type == "bearer":
        headers["Authorization"] = f"Bearer {secret}"
    else:
        headers[config.auth_header or "X-API-Key"] = secret
    return headers


def execute_external_api(
    config: ExternalAPI,
    parameters: dict[str, Any] | None = None,
    client: httpx.Client | None = None,
) -> str:
    """Call one configured endpoint without exposing authentication material."""
    url = f"{config.base_url.rstrip('/')}/{config.endpoint.lstrip('/')}"
    validate_public_destination(url)
    values = parameters or {}
    request_client = client or httpx.Client(
        timeout=REQUEST_TIMEOUT_SECONDS,
        follow_redirects=False,
    )
    owns_client = client is None
    try:
        if config.method == "GET":
            response = request_client.get(
                url,
                params={**(config.query_params or {}), **values},
                headers=_request_headers(config),
            )
        else:
            response = request_client.post(
                url,
                params=config.query_params or {},
                json=values,
                headers=_request_headers(config),
            )
        response.raise_for_status()
        try:
            content = json.dumps(response.json(), ensure_ascii=False)
        except ValueError:
            content = response.text
        return content[:MAX_RESPONSE_CHARS]
    except httpx.HTTPError as exc:
        raise ExternalAPIError("The external API request failed") from exc
    finally:
        if owns_client:
            request_client.close()


def _tool_name(config: ExternalAPI) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_]+", "_", config.name).strip("_").lower() or "api"
    return f"external_api_{config.id}_{slug}"


def build_external_api_tool(config: ExternalAPI) -> StructuredTool:
    def call_api(parameters: dict[str, Any] | None = None) -> str:
        return execute_external_api(config, parameters)

    return StructuredTool.from_function(
        func=call_api,
        name=_tool_name(config),
        description=(
            f"{config.description or f'Call the {config.name} external API.'} "
            f"Uses {config.method} {config.endpoint}."
        ),
        args_schema=ExternalAPIInput,
    )


def get_external_api_tools(configs: list[ExternalAPI]) -> list[StructuredTool]:
    return [build_external_api_tool(config) for config in configs]
