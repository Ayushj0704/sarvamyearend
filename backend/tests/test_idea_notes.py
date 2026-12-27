"""Tests for optional keyword-retrieval idea notes."""

from __future__ import annotations

import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from backend.schemas import IdeasRequest
from backend.services.ad_workshop import generate_campaign_ideas
from backend.services.idea_notes import load_idea_notes, retrieve_idea_notes

PROFILE = {
    "business_name": "Meera Candles",
    "products": "Handmade soy candles and gift sets",
    "prices": "Gift set ₹499",
    "tone": "friendly",
    "language": "en",
}


def fake_client():
    client = Mock()
    content = json.dumps(
        {
            "different_project": False,
            "ideas": [
                {"title": "One", "reason": "Reason one."},
                {"title": "Two", "reason": "Reason two."},
                {"title": "Three", "reason": "Reason three."},
            ],
        }
    )
    message = SimpleNamespace(content=content, reasoning_content=None)
    choice = SimpleNamespace(message=message, finish_reason="stop", index=0)
    client.chat.completions_v2 = Mock(return_value=SimpleNamespace(choices=[choice]))
    return client


class IdeaNotesTests(unittest.TestCase):
    def test_idea_notes_file_has_30_to_50_unique_notes(self):
        notes = load_idea_notes()
        self.assertGreaterEqual(len(notes), 30)
        self.assertLessEqual(len(notes), 50)
        self.assertEqual(len({note["id"] for note in notes}), len(notes))
        for note in notes:
            self.assertTrue(note["note"].strip())
            self.assertIsInstance(note["tags"], list)

    def test_retrieve_idea_notes_scores_simple_keywords(self):
        notes = retrieve_idea_notes("Diwali gifting for scented candles", limit=4)
        self.assertGreater(len(notes), 0)
        self.assertLessEqual(len(notes), 4)
        self.assertTrue(
            any("diwali" in note["tags"] or "candle" in note["tags"] for note in notes)
        )

    def test_retrieve_idea_notes_falls_back_to_evergreen_notes(self):
        notes = retrieve_idea_notes("zzzzz qqqqq unknown topic", limit=3)
        self.assertEqual(len(notes), 3)
        self.assertTrue(all("evergreen" in note["tags"] for note in notes))

    @patch("backend.services.ad_workshop.get_client")
    def test_idea_notes_are_optional_in_ideas_request(self, get_client):
        client = fake_client()
        get_client.return_value = client
        off_request = IdeasRequest(
            occasion="Diwali gifting",
            profile=PROFILE,
            recent_ads=[],
        )
        generate_campaign_ideas(off_request)
        off_user = client.chat.completions_v2.call_args.kwargs["messages"][1][
            "content"
        ]
        self.assertNotIn("idea_notes_reference", off_user)

        client = fake_client()
        get_client.return_value = client
        on_request = IdeasRequest(
            occasion="Diwali gifting",
            profile=PROFILE,
            recent_ads=[],
            use_idea_notes=True,
        )
        generate_campaign_ideas(on_request)
        kwargs = client.chat.completions_v2.call_args.kwargs
        on_user = kwargs["messages"][1]["content"]
        self.assertIn("idea_notes_reference", on_user)
        self.assertIn("Diwali", on_user)
        self.assertIn("reference", kwargs["messages"][0]["content"].lower())
        # One click still makes exactly one Sarvam call.
        client.chat.completions_v2.assert_called_once()


if __name__ == "__main__":
    unittest.main()
