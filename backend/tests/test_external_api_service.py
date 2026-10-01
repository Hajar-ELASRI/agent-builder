"""Tests for guarded REST calls and dynamic API tools."""

import json
import unittest
from unittest.mock import Mock, patch

import httpx

from models.external_api import ExternalAPI
from services.external_api_service import (
    ExternalAPIError,
    build_external_api_tool,
    execute_external_api,
    validate_public_destination,
)


def weather_api() -> ExternalAPI:
    return ExternalAPI(
        id=12,
        agent_id=3,
        name="Weather Lookup",
        description="Read the current weather for a city.",
        base_url="https://api.example.com",
        endpoint="/v1/weather",
        method="GET",
        headers={"Accept": "application/json"},
        query_params={"units": "metric"},
        auth_type="bearer",
        secret_env_var="WEATHER_API_KEY",
        auth_header="Authorization",
    )


class ExternalAPIServiceTests(unittest.TestCase):
    def test_calls_get_with_backend_secret_and_returns_bounded_json(self) -> None:
        client = Mock()
        response = httpx.Response(
            200,
            json={"temperature": 21},
            request=httpx.Request("GET", "https://api.example.com/v1/weather"),
        )
        client.get.return_value = response

        with patch("services.external_api_service.validate_public_destination"), patch.dict(
            "os.environ", {"WEATHER_API_KEY": "server-only-secret"}
        ):
            result = execute_external_api(weather_api(), {"city": "Rabat"}, client=client)

        self.assertEqual(json.loads(result), {"temperature": 21})
        request = client.get.call_args
        self.assertEqual(request.kwargs["params"], {"units": "metric", "city": "Rabat"})
        self.assertEqual(request.kwargs["headers"]["Authorization"], "Bearer server-only-secret")

    def test_builds_a_named_langchain_tool(self) -> None:
        tool = build_external_api_tool(weather_api())
        self.assertEqual(tool.name, "external_api_12_weather_lookup")
        self.assertIn("current weather", tool.description)
        self.assertIn("parameters", tool.args_schema.model_fields)

    def test_blocks_private_destination(self) -> None:
        with self.assertRaises(ExternalAPIError):
            validate_public_destination("http://127.0.0.1/internal")

    def test_requires_secret_only_from_backend_environment(self) -> None:
        with patch("services.external_api_service.validate_public_destination"), patch.dict(
            "os.environ", {}, clear=True
        ):
            with self.assertRaisesRegex(ExternalAPIError, "WEATHER_API_KEY"):
                execute_external_api(weather_api(), {}, client=Mock())


if __name__ == "__main__":
    unittest.main()
