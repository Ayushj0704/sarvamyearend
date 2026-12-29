"""Canva Connect OAuth, poster import and video template routes."""

from __future__ import annotations

import logging
import os
import secrets
import time
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import ValidationError

from ..config import (
    MAX_CANVA_POSTER_BYTES,
    MAX_CANVA_VIDEO_BYTES,
    MAX_PHOTO_BYTES,
)
from ..schemas import (
    CanvaDesignResponse,
    CanvaOAuthStartRequest,
    CanvaOAuthStartResponse,
    CanvaPosterSpec,
    CanvaStatusResponse,
    CanvaVideoSpec,
)
from ..services.canva import (
    CanvaClient,
    CanvaConfig,
    CanvaError,
    append_query,
    build_authorize_url,
    generate_pkce_pair,
    generate_state,
    get_canva_config,
    sanitize_return_to,
)
from ..services.pptx_poster import build_layered_poster_pptx
from ..services.secure_session import (
    SessionCipherError,
    decrypt_json,
    encrypt_json,
)

logger = logging.getLogger("autoad")

router = APIRouter(prefix="/api/canva", tags=["canva"])

OAUTH_COOKIE = "autoad_canva_oauth"
SESSION_COOKIE = "autoad_canva_session"
COOKIE_PATH = "/api/canva"
OAUTH_COOKIE_MAX_AGE = 600
SESSION_COOKIE_MAX_AGE = 30 * 24 * 60 * 60
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
ALLOWED_PHOTO_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}


def _cookie_secure(request: Request) -> bool:
    override = os.getenv("CANVA_COOKIE_SECURE", "").strip().lower()
    if override in ("1", "true", "yes", "on"):
        return True
    if override in ("0", "false", "no", "off"):
        return False
    forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
    if forwarded:
        return forwarded == "https"
    return request.url.scheme == "https"


def _set_cookie(
    response,
    request: Request,
    name: str,
    value: str,
    max_age: int,
) -> None:
    response.set_cookie(
        key=name,
        value=value,
        max_age=max_age,
        httponly=True,
        secure=_cookie_secure(request),
        samesite="lax",
        path=COOKIE_PATH,
    )


def _clear_cookie(response, request: Request, name: str) -> None:
    response.delete_cookie(
        key=name,
        httponly=True,
        secure=_cookie_secure(request),
        samesite="lax",
        path=COOKIE_PATH,
    )


def _decrypt_cookie(request: Request, name: str, config: CanvaConfig) -> dict | None:
    raw = request.cookies.get(name)
    if not raw or not config.token_secret:
        return None
    try:
        payload = decrypt_json(raw, config.token_secret)
    except SessionCipherError:
        return None
    return payload if isinstance(payload, dict) else None


def _load_session(request: Request, config: CanvaConfig) -> dict | None:
    payload = _decrypt_cookie(request, SESSION_COOKIE, config)
    if not payload or not payload.get("access_token"):
        return None
    return payload


def _token_payload(
    data: dict[str, Any],
    *,
    previous_refresh: str = "",
    now: float | None = None,
) -> dict[str, Any]:
    access_token = str(data.get("access_token") or "").strip()
    if not access_token:
        raise CanvaError(
            "Canva did not return an access token. Try connecting again.",
            status_code=502,
            code="missing_access_token",
        )
    try:
        expires_in = int(data.get("expires_in") or 0)
    except (TypeError, ValueError):
        expires_in = 0
    current = time.time() if now is None else float(now)
    return {
        "access_token": access_token,
        "refresh_token": str(data.get("refresh_token") or previous_refresh or ""),
        "token_type": str(data.get("token_type") or "Bearer"),
        "scope": str(data.get("scope") or ""),
        "expires_at": int(current + max(0, expires_in)),
    }


def _ensure_session(
    session: dict | None,
    config: CanvaConfig,
    client: CanvaClient,
) -> tuple[dict, bool]:
    if not session:
        raise CanvaError(
            "Connect Canva first to edit directly in Canva.",
            status_code=401,
            code="not_connected",
        )
    try:
        expires_at = int(session.get("expires_at") or 0)
    except (TypeError, ValueError):
        expires_at = 0
    if expires_at > int(time.time()) + 60:
        return session, False
    refresh_token = str(session.get("refresh_token") or "")
    if not refresh_token:
        raise CanvaError(
            "Your Canva session expired. Connect Canva again.",
            status_code=401,
            code="session_expired",
        )
    try:
        token_data = client.refresh_token(refresh_token)
    except CanvaError as exc:
        if exc.status_code in (400, 401, 403):
            raise CanvaError(
                "Your Canva session expired. Connect Canva again.",
                status_code=401,
                code="session_expired",
            ) from None
        raise
    return _token_payload(token_data, previous_refresh=refresh_token), True


def _attach_session(
    response,
    request: Request,
    config: CanvaConfig,
    session: dict | None,
    refreshed: bool,
) -> None:
    if refreshed and session:
        _set_cookie(
            response,
            request,
            SESSION_COOKIE,
            encrypt_json(session, config.token_secret),
            SESSION_COOKIE_MAX_AGE,
        )


def _error_response(
    exc: CanvaError,
    request: Request,
    config: CanvaConfig,
    *,
    session: dict | None = None,
    refreshed: bool = False,
) -> JSONResponse:
    response = JSONResponse({"detail": exc.message}, status_code=exc.status_code)
    if refreshed and session:
        _attach_session(response, request, config, session, refreshed)
    if exc.status_code == 401 or exc.code in ("session_expired", "not_connected"):
        _clear_cookie(response, request, SESSION_COOKIE)
    return response


def _json_response(
    payload: dict[str, Any],
    request: Request,
    config: CanvaConfig,
    *,
    session: dict | None = None,
    refreshed: bool = False,
) -> JSONResponse:
    response = JSONResponse(payload)
    _attach_session(response, request, config, session, refreshed)
    return response


def _parse_spec(raw: str, model_type):
    try:
        return model_type.model_validate_json(raw or "{}")
    except ValidationError:
        raise HTTPException(
            status_code=400,
            detail="The Canva details were not valid. Close Canva and try again.",
        ) from None


def _status_payload(request: Request, config: CanvaConfig) -> dict[str, Any]:
    session = _load_session(request, config)
    connected = bool(session)
    expired = False
    if connected:
        try:
            expired = int(session.get("expires_at") or 0) <= int(time.time())
        except (TypeError, ValueError):
            expired = True
    if not config.configured:
        message = (
            "Canva direct editing is not configured on this server yet. "
            "Download for Canva still works."
        )
    elif not connected:
        message = "Connect Canva to open posters and videos in your Canva account."
    elif expired:
        message = "Your Canva session expired. Connect Canva again to keep editing."
    else:
        message = "Canva is connected for direct poster and video handoff."
    payload = CanvaStatusResponse(
        configured=config.configured,
        connected=connected,
        expired=expired,
        scopes=list(config.scopes),
        missing=config.missing_fields,
        video_template_configured=bool(
            config.configured and config.video_template_configured
        ),
        message=message,
    )
    return payload.model_dump()


@router.get("/status", response_model=CanvaStatusResponse)
def canva_status(request: Request) -> JSONResponse:
    config = get_canva_config()
    return JSONResponse(_status_payload(request, config))


def _oauth_start_values(
    config: CanvaConfig, return_to: str
) -> tuple[str, str]:
    state = generate_state()
    verifier, challenge = generate_pkce_pair()
    authorize_url = build_authorize_url(config, state=state, challenge=challenge)
    oauth_payload = {
        "state": state,
        "code_verifier": verifier,
        "return_to": sanitize_return_to(return_to),
        "created_at": int(time.time()),
    }
    cookie = encrypt_json(oauth_payload, config.token_secret)
    return authorize_url, cookie


@router.post("/oauth/start", response_model=CanvaOAuthStartResponse)
def canva_oauth_start(
    body: CanvaOAuthStartRequest,
    request: Request,
) -> JSONResponse:
    config = get_canva_config()
    if not config.configured:
        raise HTTPException(
            status_code=503,
            detail=(
                "Canva direct editing is not configured on this server yet. "
                "Download for Canva still works."
            ),
        )
    authorize_url, cookie = _oauth_start_values(config, body.return_to)
    response = JSONResponse({"authorize_url": authorize_url})
    _set_cookie(response, request, OAUTH_COOKIE, cookie, OAUTH_COOKIE_MAX_AGE)
    return response


@router.get("/oauth/start")
def canva_oauth_start_redirect(
    request: Request,
    return_to: str = Query(default=""),
) -> RedirectResponse:
    config = get_canva_config()
    if not config.configured:
        raise HTTPException(
            status_code=503,
            detail=(
                "Canva direct editing is not configured on this server yet. "
                "Download for Canva still works."
            ),
        )
    authorize_url, cookie = _oauth_start_values(config, return_to)
    response = RedirectResponse(authorize_url, status_code=302)
    _set_cookie(response, request, OAUTH_COOKIE, cookie, OAUTH_COOKIE_MAX_AGE)
    return response


@router.get("/oauth/callback")
def canva_oauth_callback(
    request: Request,
    code: str = Query(default=""),
    state: str = Query(default=""),
    error: str = Query(default=""),
    error_description: str = Query(default=""),
) -> RedirectResponse:
    config = get_canva_config()
    if not config.configured:
        raise HTTPException(
            status_code=503,
            detail=(
                "Canva direct editing is not configured on this server yet. "
                "Download for Canva still works."
            ),
        )
    oauth = _decrypt_cookie(request, OAUTH_COOKIE, config)
    if not oauth:
        raise HTTPException(
            status_code=400,
            detail="Canva sign-in expired. Start the Canva connection again.",
        )
    try:
        created_at = int(oauth.get("created_at") or 0)
    except (TypeError, ValueError):
        created_at = 0
    if int(time.time()) - created_at > OAUTH_COOKIE_MAX_AGE:
        raise HTTPException(
            status_code=400,
            detail="Canva sign-in expired. Start the Canva connection again.",
        )
    expected_state = str(oauth.get("state") or "")
    if not state or not expected_state or not secrets.compare_digest(state, expected_state):
        raise HTTPException(
            status_code=400,
            detail="Canva sign-in did not match this browser. Start the connection again.",
        )

    return_to = sanitize_return_to(str(oauth.get("return_to") or ""))
    error_message = ""

    if error:
        message_value = "Canva connection was cancelled or denied."
        if error == "access_denied":
            message_value = "Canva access was not granted. You can still download for Canva."
        error_message = message_value
    elif not code:
        error_message = "Canva did not return an authorization code. Try connecting again."

    if error_message:
        target = append_query(return_to, canva="error", canva_message=error_message)
        response = RedirectResponse(target, status_code=302)
        _clear_cookie(response, request, OAUTH_COOKIE)
        return response

    client = CanvaClient(config)
    try:
        token_data = client.exchange_code(code, str(oauth.get("code_verifier") or ""))
        session = _token_payload(token_data)
    except CanvaError as exc:
        logger.warning("Canva token exchange failed: %s", exc.code)
        message_value = exc.message if exc.message else "Could not connect Canva. Try again."
        target = append_query(return_to, canva="error", canva_message=message_value[:240])
        response = RedirectResponse(target, status_code=302)
        _clear_cookie(response, request, OAUTH_COOKIE)
        return response
    finally:
        client.close()

    target = append_query(return_to, canva="connected")
    response = RedirectResponse(target, status_code=302)
    _set_cookie(
        response,
        request,
        SESSION_COOKIE,
        encrypt_json(session, config.token_secret),
        SESSION_COOKIE_MAX_AGE,
    )
    _clear_cookie(response, request, OAUTH_COOKIE)
    return response


@router.post("/disconnect")
def canva_disconnect(request: Request) -> JSONResponse:
    config = get_canva_config()
    response = JSONResponse({"connected": False})
    if config.token_secret:
        _clear_cookie(response, request, SESSION_COOKIE)
        _clear_cookie(response, request, OAUTH_COOKIE)
    return response


def _require_design_with_edit_url(design: dict[str, str]) -> dict[str, str]:
    if not design.get("edit_url"):
        raise CanvaError(
            "Canva did not return an edit link. Try the download fallback.",
            status_code=502,
            code="missing_edit_url",
        )
    return design


@router.post("/import/poster", response_model=CanvaDesignResponse)
async def canva_import_poster(
    request: Request,
    png: UploadFile = File(...),
    spec: str = Form("{}"),
    photo: UploadFile | None = File(default=None),
) -> JSONResponse:
    config = get_canva_config()
    if not config.configured:
        raise HTTPException(
            status_code=503,
            detail=(
                "Canva direct editing is not configured on this server yet. "
                "Download for Canva still works."
            ),
        )
    poster_spec = _parse_spec(spec, CanvaPosterSpec)

    png_bytes = await png.read(MAX_CANVA_POSTER_BYTES + 1)
    if not png_bytes:
        raise HTTPException(status_code=400, detail="The poster image was empty. Try again.")
    if len(png_bytes) > MAX_CANVA_POSTER_BYTES:
        raise HTTPException(
            status_code=413,
            detail="The poster image is too large for Canva. Try the download fallback.",
        )
    if not png_bytes.startswith(PNG_SIGNATURE):
        raise HTTPException(
            status_code=400,
            detail="The poster image was not a valid PNG. Try downloading it instead.",
        )

    photo_bytes = b""
    photo_valid = False
    if photo is not None:
        try:
            photo_bytes = await photo.read(MAX_PHOTO_BYTES + 1)
            content_type = (photo.content_type or "").split(";")[0].strip().lower()
            if (
                0 < len(photo_bytes) <= MAX_PHOTO_BYTES
                and content_type in ALLOWED_PHOTO_TYPES
            ):
                photo_valid = True
        finally:
            await photo.close()

    client = CanvaClient(config)
    session: dict | None = None
    refreshed = False
    try:
        session, refreshed = _ensure_session(_load_session(request, config), config, client)
        access_token = str(session["access_token"])
        title = poster_spec.title or "AutoAd poster"
        method = "layered_pptx"
        fallback = False
        message = "Opened as an editable layered poster in Canva."
        design: dict[str, str] | None = None
        asset_id = ""

        if photo_valid:
            try:
                pptx_bytes = build_layered_poster_pptx(
                    poster_spec.model_dump(), photo_bytes
                )
                design = client.import_design(
                    access_token,
                    pptx_bytes,
                    title=title,
                    mime_type=(
                        "application/vnd.openxmlformats-officedocument."
                        "presentationml.presentation"
                    ),
                )
                _require_design_with_edit_url(design)
            except CanvaError as exc:
                if exc.status_code == 401:
                    return _error_response(
                        exc,
                        request,
                        config,
                        session=session,
                        refreshed=refreshed,
                    )
                logger.info("Layered poster import failed, using PNG fallback: %s", exc.code)
                design = None
            except Exception:
                logger.exception("Could not build layered poster PPTX")
                design = None

        if design is None:
            method = "png"
            fallback = bool(photo_valid)
            message = (
                "Opened as an image-layer poster in Canva. Editable text layers "
                "were unavailable, so the PNG fallback was used."
                if fallback
                else "Opened your poster PNG in Canva."
            )
            asset = client.upload_asset(
                access_token,
                png_bytes,
                name=f"{title} poster.png",
            )
            asset_id = str(asset.get("id") or "")
            design = client.create_design_from_asset(
                access_token,
                asset_id=asset_id,
                title=title,
                width=1080,
                height=1080,
            )
            _require_design_with_edit_url(design)

        payload = CanvaDesignResponse(
            method=method,
            design_id=design.get("id", ""),
            title=design.get("title", "") or title,
            edit_url=design.get("edit_url", ""),
            view_url=design.get("view_url", ""),
            asset_id=asset_id,
            fallback=fallback,
            message=message,
        )
        return _json_response(
            payload.model_dump(),
            request,
            config,
            session=session,
            refreshed=refreshed,
        )
    except CanvaError as exc:
        return _error_response(
            exc,
            request,
            config,
            session=session,
            refreshed=refreshed,
        )
    finally:
        client.close()
        await png.close()


@router.post("/import/video", response_model=CanvaDesignResponse)
async def canva_import_video(
    request: Request,
    video: UploadFile = File(...),
    spec: str = Form("{}"),
) -> JSONResponse:
    config = get_canva_config()
    if not config.configured:
        raise HTTPException(
            status_code=503,
            detail=(
                "Canva direct editing is not configured on this server yet. "
                "Download for Canva still works."
            ),
        )
    video_spec = _parse_spec(spec, CanvaVideoSpec)

    video_bytes = await video.read(MAX_CANVA_VIDEO_BYTES + 1)
    content_type = (video.content_type or "").split(";")[0].strip().lower()
    filename = (video.filename or "").lower()
    await video.close()
    if not video_bytes:
        raise HTTPException(status_code=400, detail="The video file was empty. Try again.")
    if len(video_bytes) > MAX_CANVA_VIDEO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="The video is too large for Canva. Use the download fallback.",
        )
    if not (
        content_type in ("video/mp4", "application/mp4")
        or filename.endswith(".mp4")
    ):
        raise HTTPException(
            status_code=400,
            detail="Choose an MP4 video for Canva.",
        )

    client = CanvaClient(config)
    session: dict | None = None
    refreshed = False
    try:
        session, refreshed = _ensure_session(_load_session(request, config), config, client)
        access_token = str(session["access_token"])
        title = video_spec.title or "AutoAd video"
        asset = client.upload_asset(
            access_token,
            video_bytes,
            name=f"{title}.mp4",
        )
        asset_id = str(asset.get("id") or "")

        if not config.video_template_configured:
            payload = CanvaDesignResponse(
                method="video_asset_fallback",
                title=title,
                asset_id=asset_id,
                fallback=True,
                message=(
                    "The video was uploaded to your Canva projects, but a Canva "
                    "Brand Template is not configured on this server yet. The "
                    "MP4 download fallback remains available."
                ),
            )
            return _json_response(
                payload.model_dump(),
                request,
                config,
                session=session,
                refreshed=refreshed,
            )

        video_field = config.video_field_map.get("video", "video")
        autofill_data: dict[str, dict[str, str]] = {
            video_field: {"type": "video", "asset_id": asset_id}
        }
        for semantic, template_field in config.video_field_map.items():
            if semantic == "video" or template_field == video_field:
                continue
            value = video_spec.fields.get(semantic, "").strip()
            if value:
                autofill_data[template_field] = {"type": "text", "text": value[:500]}

        try:
            design = client.create_autofill(
                access_token,
                template_id=config.video_template_id,
                title=title,
                data=autofill_data,
            )
            _require_design_with_edit_url(design)
            payload = CanvaDesignResponse(
                method="video_template",
                design_id=design.get("id", ""),
                title=design.get("title", "") or title,
                edit_url=design.get("edit_url", ""),
                view_url=design.get("view_url", ""),
                asset_id=asset_id,
                fallback=False,
                message="Opened your Canva video template with editable text fields.",
            )
        except CanvaError as exc:
            if exc.status_code == 401:
                return _error_response(
                    exc,
                    request,
                    config,
                    session=session,
                    refreshed=refreshed,
                )
            logger.info("Canva video autofill failed, using asset fallback: %s", exc.code)
            payload = CanvaDesignResponse(
                method="video_asset_fallback",
                title=title,
                asset_id=asset_id,
                fallback=True,
                message=(
                    "The video was uploaded to your Canva projects, but the Brand "
                    "Template autofill could not finish. Brand Templates need a "
                    "Canva Pro, Teams or Enterprise plan and a matching template. "
                    "The MP4 download fallback remains available."
                ),
            )
        return _json_response(
            payload.model_dump(),
            request,
            config,
            session=session,
            refreshed=refreshed,
        )
    except CanvaError as exc:
        return _error_response(
            exc,
            request,
            config,
            session=session,
            refreshed=refreshed,
        )
    finally:
        client.close()
