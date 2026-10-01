# Agent Builder Platform

MVP complet pour configurer, sécuriser, exécuter et superviser des agents LangChain. L'application réunit une API FastAPI/SQLite, un builder React, une simulation dynamique, des ressources documentaires, des connexions API contrôlées et un historique d'exécution.

## Démarrer le projet

Open two terminals from this `agent-builder` directory.

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

The API health check is available at `http://127.0.0.1:8000/api/health`.
Interactive API documentation will be at `http://127.0.0.1:8000/docs`.
SQLite is created automatically at `backend/data/agent_builder.db` on first API start.
To use another database URL, copy `.env.example` to `.env` and change `DATABASE_URL`.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).
The top bar checks `GET /api/health` and shows whether the API is reachable. Set `VITE_API_URL` in `frontend/.env` if the backend uses another address; see `.env.example`.

Current routes: `/dashboard`, `/agents`, `/agents/create`, `/agents/:id`, `/agents/:id/edit`, `/agents/:id/execute`, `/resources`, and `/tools`. Unknown routes show a not-found page.

### Create an agent in the UI

Open `/agents/create`. Enter a name, role, at least one input field, and a prompt. Prompt placeholders such as `{product_name}` must match input field names. Output fields are optional. **Save agent** stores the configuration; **Save & simulate** stores it and opens its generated execution form.

Resources selected before the first save are uploaded once the agent exists. External API connections are managed after that first save, while tool selection is persisted with the agent. To check frontend validation independently, run `npm test` inside `frontend`.

## Phase 5: controlled tool registry

`GET /api/tools` lists the backend allow-list. The current tools are Calculator, ROAS Calculator, Current Date, and Text Statistics. The builder loads that catalog and saves selected keys with the agent. Tool implementations stay in `backend/tools`; users cannot submit Python code.

LangChain's `@tool` decorator converts each typed Python function into a tool object with a name, description, and JSON input schema. The Agent Factory resolves an agent's saved keys through `tools/registry.py` and passes only those tool objects to the LLM.

## Phase 6: dynamic LangChain Agent Factory

Copy `backend/.env.example` to `backend/.env`, then place a Google AI Studio key in `GEMINI_API_KEY`. The key remains in the backend and is never returned by the API or included in the React build. `GEMINI_MODEL` selects the model; the default is `gemini-3.5-flash-lite`. You can choose another supported model when needed and restart the backend after changing `.env`.

`services/agent_factory.py` converts a database configuration in four steps:

1. It creates a Pydantic input model from `input_schema` so runtime values can be validated.
2. It creates an optional Pydantic output model from `output_schema` for structured output.
3. It resolves `tool_keys` through the controlled registry.
4. It calls LangChain `create_agent()` with Gemini, the role as system prompt, the selected tools, and the output model.

The stored prompt template is formatted only after runtime input passes its dynamic Pydantic model. `BuiltAgent.invoke()` is called by the execution service described below.

Run the backend factory tests without contacting Gemini:

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

## Phase 7: execute and simulate

`POST /api/agents/{id}/execute` accepts either a free-form `prompt` or the original structured `input_data` object. The execution service builds the configured agent, calls Gemini, normalizes the structured response, and returns execution time plus the tools used. The two request modes are mutually exclusive.

The React route `/agents/{id}/execute` provides a chat-style prompt composer. The configured output schema defines the JSON keys returned by Gemini; when no output schema exists, a plain model answer is wrapped as `{ "response": "..." }`. **Save & simulate** in the builder saves a new agent before opening this route. Structured `input_data` remains available for API clients that need the configured prompt template.

Execution requires `GEMINI_API_KEY` or `GOOGLE_API_KEY` in `backend/.env`. Missing credentials return `503`, invalid runtime inputs return `422`, and model-provider failures return `502` without exposing secrets.

## Phase 8: dashboard and agent management

The dashboard reads `GET /api/dashboard/stats` and shows the number of saved agents, execution attempts, uploaded resources, and distinct registered tools currently selected.

`/agents` is the complete management view. Every row links to the real details page and exposes **Execute**, **Edit**, and **Delete** actions. Delete requires confirmation and removes the row without reloading the browser. The edit route loads the existing configuration into the same validated builder and persists changes with `PUT /api/agents/{id}`.

The details route displays the role, prompt template, input and output schemas, selected tools, and timestamps directly from the API.

## Phase 9: resources and simple context injection

The Builder accepts TXT, Markdown, and text-based PDF resources up to 5 MB. Files selected while creating an agent stay in React state until the configuration has an agent ID; saving then uploads them through multipart requests to `POST /api/resources/upload`. Existing resources can be removed from the edit screen, details page metadata is read from the agent response, and `/resources` provides a workspace-wide library.

The backend stores metadata and extracted text in the separate `resources` table. Physical files receive random server-generated names under `backend/uploads`, so user filenames are never trusted as paths. Extensions, PDF signatures, size, readable content, and filenames are validated or sanitized. Deleting a resource or its parent agent also removes the stored file.

At execution time, `AgentFactory` adds the extracted text to the system context with document boundaries, an instruction that document content is evidence rather than executable instructions, and a 40,000-character cap. This is **simple context injection**: every attached document is sent to the model. A future **RAG** pipeline will chunk documents, embed them, and retrieve only the passages relevant to the current question, which scales better for large knowledge collections.

Resource endpoints:

- `POST /api/resources/upload` accepts multipart fields `agent_id` and `file`.
- `GET /api/resources` lists the library; `?agent_id=1` filters it.
- `DELETE /api/resources/{resource_id}` removes metadata and the physical file.

## Phase 10: controlled external APIs

The External APIs section stores a connection name, description, HTTP method, base URL, endpoint, public headers, and default query parameters. Authentication values are never entered or returned as secrets: the configuration stores only an environment variable name such as `WEATHER_API_KEY`, while its value lives in `backend/.env`.

Each saved connection is converted into a LangChain `StructuredTool`. The model receives a simple `parameters` object: it becomes additional query parameters for GET, or the JSON body for POST. Calls use a 10-second timeout, do not follow redirects, cap returned content at 20,000 characters, and resolve the hostname before every request. Loopback, private, link-local, credential-bearing, and otherwise non-public destinations are rejected to reduce SSRF risk.

API connection endpoints:

- `POST /api/agents/{agent_id}/apis` creates a validated connection.
- `GET /api/agents/{agent_id}/apis` lists the agent's connections.
- `DELETE /api/agents/{agent_id}/apis/{api_id}` removes one connection.

To use authenticated connections, add the referenced value to `backend/.env` and restart FastAPI. For example, a configuration that references `WEATHER_API_KEY` expects `WEATHER_API_KEY=...` only in that backend file.

## Phase 11: execution history

Every call to `POST /api/agents/{id}/execute` now creates an `agent_executions` row for both successful and failed attempts. It stores JSON input and output, status, elapsed milliseconds, tools used, a safe error message when relevant, and the creation time. The immediate success response also contains `execution_id`, linking the live result to its persisted journal entry.

`GET /api/executions` returns the newest attempts first. Use `?agent_id=1` to filter by agent and `?limit=5` to bound the response; the maximum accepted limit is 200. The simulator shows the latest five attempts and `/executions` provides the workspace-wide operational journal. Dashboard execution statistics now come from this table.

History is intentionally a separate entity because one agent configuration can have many runs. Its JSON columns preserve dynamic input and output shapes without requiring a new SQL table for every agent schema. Deleting an agent also deletes its execution records. Since inputs and outputs are persisted, do not place credentials in normal agent input fields.

## Phase 12: validation, errors, and UI polish

Validation is layered. React catches incomplete forms, invalid field names, duplicate schema entries, unmatched prompt variables, and configured size limits before submission. FastAPI and Pydantic repeat the authoritative checks, reject unknown properties, cap collection sizes, and validate dynamic execution values even when a client bypasses the UI.

Expected API failures are shown next to the relevant workflow, invalid builder submissions focus the first problematic control, and destructive actions use an accessible confirmation dialog. An application-level error boundary provides a recovery screen for unexpected rendering failures. Forms include explicit labels, names, focus states, autocomplete intent, busy states, and keyboard-safe dialog behavior.

Run the complete verification suite with:

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v

cd ..\frontend
npm test
npm run build
```

## Phase 2: API des agents

Try the endpoints in `/docs`:

- `POST /api/agents` creates an agent (`201`).
- `GET /api/agents` lists all agents.
- `GET /api/agents/{id}` reads one agent (`404` if absent).
- `PUT /api/agents/{id}` replaces its complete configuration.
- `DELETE /api/agents/{id}` deletes it (`204`).

Example body for `POST` and `PUT`:

```json
{
  "name": "MarketingAgent",
  "description": "Creates marketing plans",
  "role": "You are a digital marketing expert.",
  "prompt_template": "Create a plan for {product} with a budget of {budget}.",
  "input_schema": [
    {"name": "product", "type": "string", "description": "Product name", "required": true},
    {"name": "budget", "type": "number", "description": "Budget", "required": true}
  ],
  "output_schema": [
    {"name": "strategy", "type": "string", "description": "Suggested strategy"}
  ]
}
```

Pydantic returns `422` for invalid requests, including duplicate field names and prompt placeholders that do not match an input. Put literal braces in a prompt as `{{` and `}}`.

For now, SQLAlchemy `create_all()` creates missing tables on startup. It does not migrate existing tables; database migrations will be needed when the schema evolves.

## Planned boundaries

Interface conventions and design decisions are documented in [docs/INTERFACE.md](docs/INTERFACE.md). The builder defaults to free-form prompt interaction, with structured input configuration available under Advanced configuration.

- `backend/routers`: HTTP endpoints only.
- `backend/services`: application logic, including dynamic agent construction.
- `backend/models`: SQLAlchemy persistence entities.
- `backend/schemas`: Pydantic request/response contracts.
- `backend/tools`: trusted, backend-owned tools only.
- `frontend/src/pages`: route-level screens.
- `frontend/src/components`: reusable UI pieces.
- `frontend/src/services`: HTTP client and API calls.
