"""Signed anonymous workspace persistence routes."""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from ..schemas import WorkspaceResponse, WorkspaceSaveRequest
from ..services import db
from ..services.workspace_auth import set_workspace_cookie, workspace_from_request

logger = logging.getLogger("autoad")
router = APIRouter(prefix="/api", tags=["workspace"])

MAX_STORE_BYTES = 3 * 1024 * 1024


@router.get("/workspace", response_model=WorkspaceResponse)
def get_workspace(request: Request) -> JSONResponse:
    workspace_id, _ = workspace_from_request(request)
    store: dict = {}
    persisted = False
    message = ""
    if db.database_configured():
        try:
            loaded = db.load_workspace_store(workspace_id)
            if loaded is not None:
                store = loaded
                persisted = True
            else:
                message = "New workspace. Local work will sync here automatically."
        except Exception as exc:
            logger.warning("Workspace load failed: %s", type(exc).__name__)
            message = "Workspace storage is temporarily unavailable. Local work is safe on this device."
    else:
        message = "Workspace database is not configured. Local work stays on this device."
    payload = WorkspaceResponse(
        workspace_id=workspace_id,
        store=store,
        persisted=persisted,
        message=message,
    )
    response = JSONResponse(payload.model_dump())
    set_workspace_cookie(response, workspace_id, request)
    return response


@router.put("/workspace", response_model=WorkspaceResponse)
def put_workspace(request: Request, body: WorkspaceSaveRequest) -> JSONResponse:
    workspace_id, _ = workspace_from_request(request)
    if len(str(body.store)) > MAX_STORE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="This workspace is too large to sync. Remove old ads or media references first.",
        )
    persisted = False
    message = ""
    if db.database_configured():
        try:
            persisted = db.save_workspace_store(workspace_id, body.store)
            if persisted:
                message = "Workspace synced to private cloud storage."
            else:
                message = "Workspace sync is unavailable. Local work is still saved on this device."
        except Exception as exc:
            logger.warning("Workspace save failed: %s", type(exc).__name__)
            raise HTTPException(
                status_code=503,
                detail="Could not sync this workspace right now. Your work is saved on this device.",
            ) from exc
    else:
        message = "Workspace database is not configured. Local work stays on this device."
    payload = WorkspaceResponse(
        workspace_id=workspace_id,
        store=body.store,
        persisted=persisted,
        message=message,
    )
    response = JSONResponse(payload.model_dump())
    set_workspace_cookie(response, workspace_id, request)
    return response
