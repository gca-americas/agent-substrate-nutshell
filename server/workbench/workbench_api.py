"""FastAPI router exposing the `/api/workbench/*` endpoints for Project Workbench."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from .workbench_engine import WorkbenchEngine


class CodeWriteRequest(BaseModel):
    file: str
    content: str
    region: str | None = None


class CodeResetRequest(BaseModel):
    file: str
    region: str | None = None
    hole_id: str | None = None


class CodeFillRequest(BaseModel):
    hole_id: str | None = None
    hole_ids: list[str] | None = None


def create_workbench_router(engine: WorkbenchEngine) -> APIRouter:
    """Create a FastAPI APIRouter wired to a WorkbenchEngine instance."""
    router = APIRouter(prefix="/api/workbench", tags=["workbench"])

    @router.get("/code")
    async def get_code(
        file: str = Query(..., description="Repo-relative file path"),
        region: str | None = Query(None, description="Optional region marker ID"),
    ) -> dict:
        try:
            return engine.read_code(file=file, region=region)
        except PermissionError as e:
            raise HTTPException(status_code=403, detail=str(e)) from e
        except (FileNotFoundError, KeyError) as e:
            raise HTTPException(status_code=404, detail=str(e)) from e

    @router.post("/code")
    async def post_code(body: CodeWriteRequest) -> dict:
        try:
            return engine.write_code(file=body.file, content=body.content, region=body.region)
        except PermissionError as e:
            raise HTTPException(status_code=403, detail=str(e)) from e
        except (FileNotFoundError, KeyError) as e:
            raise HTTPException(status_code=404, detail=str(e)) from e

    @router.post("/code/reset")
    async def post_reset(body: CodeResetRequest) -> dict:
        try:
            return engine.reset_code(file=body.file, region=body.region, hole_id=body.hole_id)
        except PermissionError as e:
            raise HTTPException(status_code=403, detail=str(e)) from e
        except (FileNotFoundError, KeyError) as e:
            raise HTTPException(status_code=404, detail=str(e)) from e

    @router.post("/code/fill")
    async def post_fill(body: CodeFillRequest) -> dict:
        ids: list[str] = []
        if body.hole_id:
            ids.append(body.hole_id)
        if body.hole_ids:
            ids.extend(body.hole_ids)
        if not ids:
            raise HTTPException(status_code=400, detail="Provide hole_id or hole_ids")
        try:
            return engine.fill_holes(ids)
        except PermissionError as e:
            raise HTTPException(status_code=403, detail=str(e)) from e
        except (FileNotFoundError, KeyError) as e:
            raise HTTPException(status_code=404, detail=str(e)) from e

    @router.get("/status")
    async def get_status() -> dict:
        return {"holes": engine.get_status()}

    return router
