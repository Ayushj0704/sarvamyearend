"""FastAPI application for AutoAd."""

from __future__ import annotations

import logging

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .api import ads, canva, health, links, social, speech, studio, video, workspace
from .config import FRONTEND_DIST
from .errors import validation_exception_handler

logging.basicConfig(level=logging.INFO)


def _mount_frontend(application: FastAPI) -> None:
    """Serve the production React build, with a fallback for client-side routes."""
    if not FRONTEND_DIST.is_dir():
        return

    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        application.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    resolved_dist = FRONTEND_DIST.resolve()
    index_file = FRONTEND_DIST / "index.html"

    @application.api_route(
        "/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False
    )
    async def serve_frontend(full_path: str) -> FileResponse:
        # Unknown API routes must stay JSON, never the React index page.
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")

        if full_path:
            candidate = (resolved_dist / full_path).resolve()
            if candidate.is_relative_to(resolved_dist) and candidate.is_file():
                return FileResponse(candidate)

        if index_file.is_file():
            return FileResponse(index_file)

        raise HTTPException(status_code=404, detail="Not Found")


def create_app() -> FastAPI:
    application = FastAPI(title="AutoAd API")

    application.add_exception_handler(
        RequestValidationError, validation_exception_handler
    )
    application.include_router(health.router)
    application.include_router(ads.router)
    application.include_router(speech.router)
    application.include_router(video.router)
    application.include_router(links.router)
    application.include_router(social.router)
    application.include_router(canva.router)
    application.include_router(studio.router)
    application.include_router(workspace.router)
    _mount_frontend(application)

    return application


app = create_app()
