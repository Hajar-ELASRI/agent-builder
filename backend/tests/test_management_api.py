"""End-to-end API checks for the phase 8 management workflow."""

import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from google.genai.errors import ServerError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from database import Base, get_db
from main import app
from routers.agents import provider_failure_message
from services.resource_service import ResourceService, get_resource_service
from services.execution_service import ExecutionResult
from services.agent_factory import AgentInputError


class AgentManagementApiTests(unittest.TestCase):
    def test_provider_demand_error_has_actionable_safe_message(self) -> None:
        provider_error = ServerError(
            503,
            {"error": {"code": 503, "status": "UNAVAILABLE", "message": "Temporary demand"}},
        )
        self.assertEqual(
            provider_failure_message(provider_error),
            "Gemini is temporarily busy. Try again shortly.",
        )

    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.upload_dir = Path(__file__).parent / "test_uploads"
        self.upload_dir.mkdir(exist_ok=True)
        self.resource_service = ResourceService(self.upload_dir)

        def test_db():
            with Session(self.engine) as session:
                yield session

        app.dependency_overrides[get_db] = test_db
        app.dependency_overrides[get_resource_service] = lambda: self.resource_service
        self.client = TestClient(app)

    def tearDown(self) -> None:
        self.client.close()
        app.dependency_overrides.clear()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()
        for path in self.upload_dir.iterdir():
            if path.is_file():
                path.unlink()

    def test_create_edit_delete_and_dashboard_refresh(self) -> None:
        payload = {
            "name": "ResearchAgent",
            "description": "Summarizes a topic",
            "role": "You are a concise researcher.",
            "prompt_template": "Summarize {topic}.",
            "input_schema": [
                {"name": "topic", "type": "string", "description": "Subject", "required": True}
            ],
            "output_schema": [],
            "tool_keys": ["current_date"],
        }

        created = self.client.post("/api/agents", json=payload)
        self.assertEqual(created.status_code, 201)
        agent_id = created.json()["id"]

        stats = self.client.get("/api/dashboard/stats").json()
        self.assertEqual((stats["total_agents"], stats["tools_used"]), (1, 1))

        upload = self.client.post(
            "/api/resources/upload",
            data={"agent_id": agent_id},
            files={"file": ("campaign-notes.md", b"# Facts\nThe launch date is June 4.", "text/markdown")},
        )
        self.assertEqual(upload.status_code, 201)
        self.assertEqual(upload.json()["file_type"], "markdown")
        self.assertEqual(len(list(self.upload_dir.iterdir())), 1)

        agent_with_resource = self.client.get(f"/api/agents/{agent_id}").json()
        self.assertEqual(agent_with_resource["resources"][0]["filename"], "campaign-notes.md")
        self.assertEqual(self.client.get("/api/dashboard/stats").json()["resources"], 1)

        api_config = {
            "name": "Weather",
            "description": "Fetch weather data",
            "base_url": "https://api.example.com",
            "endpoint": "/v1/weather",
            "method": "GET",
            "headers": {"Accept": "application/json"},
            "query_params": {"units": "metric"},
            "auth_type": "api_key",
            "secret_env_var": "WEATHER_API_KEY",
            "auth_header": "X-API-Key",
        }
        api_created = self.client.post(f"/api/agents/{agent_id}/apis", json=api_config)
        self.assertEqual(api_created.status_code, 201)
        api_id = api_created.json()["id"]
        self.assertNotIn("server-only-secret", api_created.text)
        self.assertEqual(len(self.client.get(f"/api/agents/{agent_id}").json()["external_apis"]), 1)

        api_deleted = self.client.delete(f"/api/agents/{agent_id}/apis/{api_id}")
        self.assertEqual(api_deleted.status_code, 204)
        self.assertEqual(self.client.get(f"/api/agents/{agent_id}/apis").json(), [])

        payload.update(name="UpdatedResearchAgent", tool_keys=[])
        updated = self.client.put(f"/api/agents/{agent_id}", json=payload)
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["name"], "UpdatedResearchAgent")
        self.assertEqual(updated.json()["tool_keys"], [])

        deleted = self.client.delete(f"/api/agents/{agent_id}")
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual(self.client.get("/api/agents").json(), [])
        self.assertEqual(list(self.upload_dir.iterdir()), [])
        final_stats = self.client.get("/api/dashboard/stats").json()
        self.assertEqual((final_stats["total_agents"], final_stats["tools_used"]), (0, 0))
        self.assertEqual(final_stats["resources"], 0)

    def test_rejects_private_api_urls_and_public_secret_headers(self) -> None:
        payload = {
            "name": "API Agent",
            "description": None,
            "role": "Use approved APIs.",
            "prompt_template": "Find {topic}.",
            "input_schema": [{"name": "topic", "type": "string", "description": "", "required": True}],
            "output_schema": [],
            "tool_keys": [],
        }
        agent_id = self.client.post("/api/agents", json=payload).json()["id"]
        config = {
            "name": "Unsafe",
            "description": "",
            "base_url": "http://127.0.0.1:8000",
            "endpoint": "/admin",
            "method": "GET",
            "headers": {"Authorization": "secret"},
            "query_params": {},
            "auth_type": "none",
            "secret_env_var": None,
            "auth_header": None,
        }

        response = self.client.post(f"/api/agents/{agent_id}/apis", json=config)

        self.assertEqual(response.status_code, 422)

    def test_rejects_unsupported_and_fake_pdf_files(self) -> None:
        payload = {
            "name": "FileAgent",
            "description": None,
            "role": "Use references.",
            "prompt_template": "Read {topic}.",
            "input_schema": [{"name": "topic", "type": "string", "description": "", "required": True}],
            "output_schema": [],
            "tool_keys": [],
        }
        agent_id = self.client.post("/api/agents", json=payload).json()["id"]

        unsupported = self.client.post(
            "/api/resources/upload",
            data={"agent_id": agent_id},
            files={"file": ("secret.exe", b"not executable", "application/octet-stream")},
        )
        fake_pdf = self.client.post(
            "/api/resources/upload",
            data={"agent_id": agent_id},
            files={"file": ("fake.pdf", b"not a pdf", "application/pdf")},
        )

        self.assertEqual(unsupported.status_code, 422)
        self.assertEqual(fake_pdf.status_code, 422)
        self.assertEqual(list(self.upload_dir.iterdir()), [])

    def test_rejects_oversized_agent_configuration(self) -> None:
        payload = {
            "name": "ValidationAgent",
            "description": None,
            "role": "You validate requests.",
            "prompt_template": "Process {field_0}.",
            "input_schema": [
                {"name": "field_0", "type": "string", "description": "", "required": True}
            ],
            "output_schema": [],
            "tool_keys": [],
        }

        oversized_role = {**payload, "role": "x" * 8001}
        too_many_inputs = {
            **payload,
            "input_schema": [
                {"name": f"field_{index}", "type": "string", "description": "", "required": True}
                for index in range(31)
            ],
        }

        self.assertEqual(self.client.post("/api/agents", json=oversized_role).status_code, 422)
        self.assertEqual(self.client.post("/api/agents", json=too_many_inputs).status_code, 422)

    def test_records_successful_and_failed_execution_attempts(self) -> None:
        payload = {
            "name": "HistoryAgent",
            "description": None,
            "role": "Answer clearly.",
            "prompt_template": "Explain {topic}.",
            "input_schema": [{"name": "topic", "type": "string", "description": "", "required": True}],
            "output_schema": [],
            "tool_keys": [],
        }
        agent_id = self.client.post("/api/agents", json=payload).json()["id"]

        with patch("routers.agents.ExecutionService") as service_class:
            service_class.return_value.execute.return_value = ExecutionResult(
                output="A concise answer",
                execution_time_ms=18.5,
                tools_used=["current_date"],
            )
            success = self.client.post(
                f"/api/agents/{agent_id}/execute",
                json={"input_data": {"topic": "agents"}},
            )

        self.assertEqual(success.status_code, 200)
        self.assertIsInstance(success.json()["execution_id"], int)

        with patch("routers.agents.ExecutionService") as service_class:
            service_class.return_value.execute.side_effect = AgentInputError("topic is required")
            failure = self.client.post(
                f"/api/agents/{agent_id}/execute",
                json={"input_data": {}},
            )

        self.assertEqual(failure.status_code, 422)
        history = self.client.get("/api/executions", params={"agent_id": agent_id}).json()
        self.assertEqual([item["status"] for item in history], ["failed", "success"])
        self.assertEqual(history[1]["output_data"], "A concise answer")
        self.assertEqual(history[1]["tools_used"], ["current_date"])
        self.assertEqual(self.client.get("/api/dashboard/stats").json()["executions"], 2)

        self.client.delete(f"/api/agents/{agent_id}")
        self.assertEqual(self.client.get("/api/executions").json(), [])

    def test_accepts_a_free_form_prompt_and_records_it(self) -> None:
        payload = {
            "name": "ChatAgent",
            "description": None,
            "role": "Answer as JSON.",
            "prompt_template": "Legacy task: {topic}",
            "input_schema": [{"name": "topic", "type": "string", "description": "", "required": True}],
            "output_schema": [{"name": "answer", "type": "string", "description": "Answer"}],
            "tool_keys": [],
        }
        agent_id = self.client.post("/api/agents", json=payload).json()["id"]

        with patch("routers.agents.ExecutionService") as service_class:
            service_class.return_value.execute.return_value = ExecutionResult(
                output={"answer": "Use a student discount"},
                execution_time_ms=12.0,
                tools_used=[],
            )
            response = self.client.post(
                f"/api/agents/{agent_id}/execute",
                json={"prompt": "Create a phone campaign for students"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["output"], {"answer": "Use a student discount"})
        service_class.return_value.execute.assert_called_once_with(
            unittest.mock.ANY,
            input_data=None,
            prompt="Create a phone campaign for students",
        )
        history = self.client.get("/api/executions", params={"agent_id": agent_id}).json()
        self.assertEqual(history[0]["input_data"], {"prompt": "Create a phone campaign for students"})


if __name__ == "__main__":
    unittest.main()
