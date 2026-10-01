"""FastAPI application entry point for Agent Builder Platform."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import Base, engine
import models  # noqa: F401 - register tables before create_all
from routers.agents import router as agents_router
from routers.dashboard import router as dashboard_router
from routers.resources import router as resources_router
from routers.external_apis import router as external_apis_router
from routers.executions import router as executions_router
from routers.tools import router as tools_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Phase 2 uses create_all for a fresh database. Schema migrations come later.
    Base.metadata.create_all(bind=engine)
    yield

app = FastAPI(
    title="Agent Builder Platform API",
    version="0.1.0",
    description="REST API for configuring and running AI agents.",
    lifespan=lifespan,
)

# The Vite development server needs permission to call this local API. In a
# deployed environment this will be replaced by the production frontend origin.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(agents_router)
app.include_router(dashboard_router)
app.include_router(resources_router)
app.include_router(external_apis_router)
app.include_router(executions_router)
app.include_router(tools_router)


@app.get("/api/health", tags=["system"])
def health_check() -> dict[str, str]:
    """Small endpoint used to verify that the API is running."""
    return {"status": "ok", "service": "agent-builder-api"}
