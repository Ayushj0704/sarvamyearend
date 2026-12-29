"""PostgreSQL persistence for workspaces, ads, jobs, media and Canva sessions.

The app keeps localStorage as an instant offline cache, then mirrors the same
workspace document to Supabase Postgres through this module. Database failures
degrade to the local cache instead of blocking ad creation.
"""

from __future__ import annotations

import contextlib
import json
import logging
import os
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Iterator

from ..config import DATABASE_URL

logger = logging.getLogger("autoad")

try:  # psycopg is optional so unit tests can run without a database.
    import psycopg
    from psycopg.types.json import Jsonb
except Exception:  # pragma: no cover - exercised only without the dependency
    psycopg = None  # type: ignore[assignment]
    Jsonb = None  # type: ignore[assignment]

_schema_lock = threading.Lock()
_schema_ready = False

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS workspaces (
    id uuid PRIMARY KEY,
    store jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS projects (
    id text PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    data jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);
CREATE TABLE IF NOT EXISTS ads (
    id text PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id text NOT NULL,
    data jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ads_workspace ON ads(workspace_id);
CREATE INDEX IF NOT EXISTS idx_ads_project ON ads(project_id);
CREATE TABLE IF NOT EXISTS generation_jobs (
    id uuid PRIMARY KEY,
    workspace_id uuid,
    project_id text NOT NULL DEFAULT '',
    ad_id text NOT NULL DEFAULT '',
    kind text NOT NULL,
    status text NOT NULL,
    route text NOT NULL DEFAULT '',
    provider_call_id text NOT NULL DEFAULT '',
    cost_micro bigint NOT NULL DEFAULT 0,
    result jsonb,
    error text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_jobs_workspace ON generation_jobs(workspace_id);
CREATE TABLE IF NOT EXISTS media_assets (
    id uuid PRIMARY KEY,
    workspace_id uuid,
    project_id text NOT NULL DEFAULT '',
    ad_id text NOT NULL DEFAULT '',
    kind text NOT NULL,
    storage_path text NOT NULL,
    mime_type text NOT NULL DEFAULT '',
    size_bytes bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_media_workspace ON media_assets(workspace_id);
CREATE TABLE IF NOT EXISTS treg_calls (
    id uuid PRIMARY KEY,
    workspace_id uuid,
    feature text NOT NULL DEFAULT '',
    route text NOT NULL DEFAULT '',
    provider_call_id text NOT NULL DEFAULT '',
    cost_micro bigint NOT NULL DEFAULT 0,
    status text NOT NULL DEFAULT 'completed',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_treg_calls_workspace ON treg_calls(workspace_id);
CREATE TABLE IF NOT EXISTS canva_sessions (
    workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
    encrypted_session text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
"""


class DatabaseError(Exception):
    pass


def _db_url() -> str:
    return os.getenv("DATABASE_URL") or DATABASE_URL


def database_configured() -> bool:
    return bool(psycopg is not None and _db_url())


def _require_psycopg() -> None:
    if psycopg is None:
        raise DatabaseError("The psycopg package is not installed.")
    if not _db_url():
        raise DatabaseError("DATABASE_URL is not configured.")


@contextlib.contextmanager
def connection() -> Iterator[Any]:
    _require_psycopg()
    try:
        conn = psycopg.connect(_db_url(), connect_timeout=10)
    except Exception as exc:
        raise DatabaseError("Could not connect to the workspace database.") from exc
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def ensure_schema() -> bool:
    global _schema_ready
    if _schema_ready:
        return True
    if not database_configured():
        return False
    with _schema_lock:
        if _schema_ready:
            return True
        try:
            with connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(SCHEMA_SQL)
            _schema_ready = True
            return True
        except Exception as exc:
            logger.warning("Database schema check failed: %s", type(exc).__name__)
            return False


def _jsonb(value: Any) -> Any:
    return Jsonb(value) if Jsonb is not None else json.dumps(value)


def normalize_uuid(value: str | None) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except Exception:
        return str(uuid.uuid4())


def _upsert_workspace(conn: Any, workspace_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO workspaces (id, store) VALUES (%s, %s)
            ON CONFLICT (id) DO NOTHING
            """,
            (workspace_id, _jsonb({})),
        )


def load_workspace_store(workspace_id: str) -> dict[str, Any] | None:
    if not ensure_schema():
        return None
    with connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT store FROM workspaces WHERE id = %s", (workspace_id,))
            row = cur.fetchone()
    if not row:
        return None
    store = row[0]
    return store if isinstance(store, dict) else {}


def save_workspace_store(workspace_id: str, store: dict[str, Any]) -> bool:
    if not ensure_schema():
        return False
    projects = store.get("projects") if isinstance(store, dict) else None
    if not isinstance(projects, list):
        projects = []
    project_ids: list[str] = []
    ad_rows: list[tuple[str, str, str, dict[str, Any]]] = []
    project_rows: list[tuple[str, str, dict[str, Any]]] = []
    for project in projects:
        if not isinstance(project, dict):
            continue
        project_id = str(project.get("id") or "").strip()
        if not project_id:
            continue
        project_ids.append(project_id)
        public_project = {k: v for k, v in project.items() if k != "ads"}
        project_rows.append((project_id, workspace_id, public_project))
        ads = project.get("ads")
        if isinstance(ads, list):
            for ad in ads:
                if not isinstance(ad, dict):
                    continue
                ad_id = str(ad.get("id") or "").strip()
                if ad_id:
                    ad_rows.append((ad_id, workspace_id, project_id, ad))

    with connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO workspaces (id, store, updated_at)
                VALUES (%s, %s, now())
                ON CONFLICT (id) DO UPDATE
                SET store = EXCLUDED.store, updated_at = now()
                """,
                (workspace_id, _jsonb(store)),
            )
            cur.execute("DELETE FROM ads WHERE workspace_id = %s", (workspace_id,))
            cur.execute("DELETE FROM projects WHERE workspace_id = %s", (workspace_id,))
            for project_id, ws_id, data in project_rows:
                cur.execute(
                    """
                    INSERT INTO projects (id, workspace_id, data, updated_at)
                    VALUES (%s, %s, %s, now())
                    ON CONFLICT (id) DO UPDATE
                    SET workspace_id = EXCLUDED.workspace_id,
                        data = EXCLUDED.data,
                        updated_at = now()
                    """,
                    (project_id, ws_id, _jsonb(data)),
                )
            for ad_id, ws_id, project_id, data in ad_rows:
                cur.execute(
                    """
                    INSERT INTO ads (id, workspace_id, project_id, data, updated_at)
                    VALUES (%s, %s, %s, %s, now())
                    ON CONFLICT (id) DO UPDATE
                    SET workspace_id = EXCLUDED.workspace_id,
                        project_id = EXCLUDED.project_id,
                        data = EXCLUDED.data,
                        updated_at = now()
                    """,
                    (ad_id, ws_id, project_id, _jsonb(data)),
                )
    return True


def record_treg_call(
    *,
    workspace_id: str | None,
    feature: str,
    route: str,
    provider_call_id: str,
    cost_micro: int,
    status: str = "completed",
    project_id: str = "",
    ad_id: str = "",
) -> bool:
    if not ensure_schema():
        return False
    ws = normalize_uuid(workspace_id) if workspace_id else None
    try:
        with connection() as conn:
            if ws:
                _upsert_workspace(conn, ws)
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO treg_calls
                        (id, workspace_id, feature, route, provider_call_id, cost_micro, status)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()),
                        ws,
                        feature[:120],
                        route[:160],
                        provider_call_id[:160],
                        max(0, int(cost_micro)),
                        status[:40],
                    ),
                )
                cur.execute(
                    """
                    INSERT INTO generation_jobs
                        (id, workspace_id, project_id, ad_id, kind, status, route,
                         provider_call_id, cost_micro, result, error)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()),
                        ws,
                        project_id[:120],
                        ad_id[:120],
                        feature[:60],
                        status[:40],
                        route[:160],
                        provider_call_id[:160],
                        max(0, int(cost_micro)),
                        _jsonb({}),
                        "",
                    ),
                )
        return True
    except Exception as exc:
        logger.warning("Could not record Treg call: %s", type(exc).__name__)
        return False


def record_media_asset(
    *,
    workspace_id: str | None,
    project_id: str,
    ad_id: str,
    kind: str,
    storage_path: str,
    mime_type: str,
    size_bytes: int,
) -> bool:
    if not ensure_schema() or not storage_path:
        return False
    ws = normalize_uuid(workspace_id) if workspace_id else None
    try:
        with connection() as conn:
            if ws:
                _upsert_workspace(conn, ws)
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO media_assets
                        (id, workspace_id, project_id, ad_id, kind, storage_path,
                         mime_type, size_bytes)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()),
                        ws,
                        project_id[:120],
                        ad_id[:120],
                        kind[:40],
                        storage_path[:500],
                        mime_type[:80],
                        max(0, int(size_bytes)),
                    ),
                )
        return True
    except Exception as exc:
        logger.warning("Could not record media asset: %s", type(exc).__name__)
        return False


def save_canva_session(workspace_id: str, encrypted_session: str) -> bool:
    if not ensure_schema():
        return False
    try:
        with connection() as conn:
            _upsert_workspace(conn, workspace_id)
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO canva_sessions (workspace_id, encrypted_session, updated_at)
                    VALUES (%s, %s, now())
                    ON CONFLICT (workspace_id) DO UPDATE
                    SET encrypted_session = EXCLUDED.encrypted_session, updated_at = now()
                    """,
                    (workspace_id, encrypted_session),
                )
        return True
    except Exception as exc:
        logger.warning("Could not save Canva session: %s", type(exc).__name__)
        return False


def load_canva_session(workspace_id: str) -> str:
    if not ensure_schema():
        return ""
    try:
        with connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT encrypted_session FROM canva_sessions WHERE workspace_id = %s",
                    (workspace_id,),
                )
                row = cur.fetchone()
        return str(row[0]) if row else ""
    except Exception:
        return ""


def database_tables() -> list[str]:
    if not ensure_schema():
        return []
    with connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT table_name FROM information_schema.tables
                WHERE table_schema = 'public' ORDER BY table_name
                """
            )
            return [row[0] for row in cur.fetchall()]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()
