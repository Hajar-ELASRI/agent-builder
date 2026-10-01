"""Upload, list, and remove agent knowledge resources."""

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import get_db
from models.agent import Agent
from models.resource import Resource
from schemas.resource import ResourceRead
from services.resource_service import ResourceService, ResourceValidationError, get_resource_service

router = APIRouter(prefix="/api/resources", tags=["resources"])


@router.post("/upload", response_model=ResourceRead, status_code=status.HTTP_201_CREATED)
async def upload_resource(
    agent_id: int = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    service: ResourceService = Depends(get_resource_service),
) -> Resource:
    if db.get(Agent, agent_id) is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    try:
        resource = await service.prepare(agent_id, file)
    except ResourceValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        await file.close()

    try:
        db.add(resource)
        db.commit()
        db.refresh(resource)
    except Exception:
        db.rollback()
        service.delete_file(resource)
        raise
    return resource


@router.get("", response_model=list[ResourceRead])
def list_resources(agent_id: int | None = None, db: Session = Depends(get_db)) -> list[Resource]:
    query = select(Resource).order_by(Resource.created_at.desc(), Resource.id.desc())
    if agent_id is not None:
        query = query.where(Resource.agent_id == agent_id)
    return list(db.scalars(query).all())


@router.delete("/{resource_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resource(
    resource_id: int,
    db: Session = Depends(get_db),
    service: ResourceService = Depends(get_resource_service),
) -> Response:
    resource = db.get(Resource, resource_id)
    if resource is None:
        raise HTTPException(status_code=404, detail="Resource not found")
    db.delete(resource)
    db.commit()
    service.delete_file(resource)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
