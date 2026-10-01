"""Public resource metadata returned by the API."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ResourceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_id: int
    filename: str
    file_type: str
    size_bytes: int
    created_at: datetime
