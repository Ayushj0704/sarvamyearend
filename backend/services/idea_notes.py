"""Tiny keyword-retrieval playbook for optional idea notes (no vector DB)."""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

IDEA_NOTES_PATH = Path(__file__).resolve().parent / "data" / "idea_notes.json"

_WORD_RE = re.compile(r"[a-z0-9]+|[\u0900-\u097f]+", re.IGNORECASE)


def _tokenize(text: str) -> list[str]:
    return [token.lower() for token in _WORD_RE.findall(text or "")]


@lru_cache(maxsize=1)
def load_idea_notes() -> tuple[dict, ...]:
    with IDEA_NOTES_PATH.open("r", encoding="utf-8") as handle:
        raw_notes = json.load(handle)
    if not isinstance(raw_notes, list):
        raise ValueError("Idea notes must be a JSON list.")
    notes = []
    for index, entry in enumerate(raw_notes):
        if not isinstance(entry, dict):
            continue
        note = entry.get("note")
        note_id = entry.get("id")
        raw_tags = entry.get("tags")
        if not isinstance(note, str) or not note.strip():
            continue
        if not isinstance(note_id, str) or not note_id.strip():
            note_id = f"note_{index + 1}"
        tags = (
            [str(tag).strip().lower() for tag in raw_tags if str(tag).strip()]
            if isinstance(raw_tags, list)
            else []
        )
        notes.append({"id": note_id.strip(), "tags": tags, "note": note.strip()})
    return tuple(notes)


def retrieve_idea_notes(query: str, limit: int = 4) -> list[dict]:
    """Return the top-scoring notes for a query using simple keyword overlap."""
    notes = load_idea_notes()
    if not notes:
        return []
    tokens = set(_tokenize(query))
    lowered_query = (query or "").lower()
    scored: list[tuple[int, int, dict]] = []
    for index, note in enumerate(notes):
        haystack = set(note["tags"]) | set(_tokenize(note["note"])) | set(_tokenize(note["id"]))
        score = sum(1 for token in tokens if token in haystack)
        # Multi-word tags (if any) are matched against the full query too.
        score += sum(
            1 for tag in note["tags"] if " " in tag and tag in lowered_query
        )
        scored.append((score, -index, note))

    matched = [item for item in scored if item[0] > 0]
    if not matched:
        decorated = [
            {**note, "tags": [*note["tags"], "evergreen"]} for note in notes
        ]
        return decorated[: max(0, limit)]

    matched.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [note for _, _, note in matched[: max(0, limit)]]
