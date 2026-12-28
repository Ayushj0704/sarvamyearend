"""Tests for Maithili handling, grounded creative direction, link previews and multi-scene video."""

from __future__ import annotations

import json
import socket
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.main import app
from backend.schemas import AdIdea, ContentRequest
from backend.services.ad_workshop import generate_ad_content
from backend.services.link_preview import (
    _extract_preview,
    fetch_link_preview,
    validate_public_http_url,
)
from backend.services.video_ad import create_video_ad


PUBLIC_PROFILE = {
    "business_name": "Meera Candles",
    "products": "Handmade soy candles and gift sets",
    "prices": "Gift set Rs 499",
    "tone": "friendly",
    "language": "en",
    "product_link": "https://shop.example/candles",
    "product_insights": "Jasmine soy wax in a reusable glass jar",
    "social_links": {
        "instagram": "https://instagram.com/meeracandles",
        "facebook": "",
        "x": "",
        "youtube": "",
        "website": "https://shop.example",
    },
}

CREATIVE_DIRECTION = {
    "headline": "Light up the year",
    "subheadline": "Handmade soy candles in reusable glass jars",
    "cta": "Explore the gift set",
    "palette": "amber",
    "poster_layout": "frame",
    "video_scenes": [
        {"kicker": "Gift", "text": "A warm New Year gift"},
        {"kicker": "Detail", "text": "Jasmine soy wax in glass"},
        {"kicker": "Closing", "text": "Explore the gift set"},
    ],
}


class MaithiliVoiceoverTests(unittest.TestCase):
    def test_maithili_voiceover_is_rejected_clearly_without_calling_sarvam(self):
        client = TestClient(app)
        with patch("backend.services.voiceover.get_client") as get_client:
            response = client.post(
                "/api/voiceover",
                json={"script": "मैथिलीमे विज्ञापन", "language": "mai"},
            )
        self.assertEqual(response.status_code, 422)
        detail = response.json()["detail"]
        self.assertIn("Maithili", detail)
        self.assertIn("Bulbul", detail)
        get_client.assert_not_called()

    def test_maithili_is_accepted_for_text_requests(self):
        request = ContentRequest(
            occasion="New Year gifting",
            profile={**PUBLIC_PROFILE, "language": "mai"},
            idea=AdIdea(title="Gift the glow", reason="Fits New Year gifting."),
        )
        self.assertEqual(request.profile.language, "mai")


class CreativeDirectionTests(unittest.TestCase):
    @patch("backend.services.ad_workshop.get_client")
    def test_returns_grounded_creative_direction_and_sends_link_context(
        self, get_client
    ):
        content = {
            "instagram_caption": "Light up the new year with handmade soy candles.",
            "whatsapp_message": "Planning a New Year gift? Our candle sets are ready.",
            "video_script": "1. Show the candle.\n2. Light it.\n3. Show the glass jar.",
            "voiceover_script": "Light up the new year with handmade soy candles.",
            "creative_direction": {
                **CREATIVE_DIRECTION,
                "headline": "  Light up the year  ",
                "video_scenes": [
                    {**scene, "text": f"  {scene['text']}  "}
                    for scene in CREATIVE_DIRECTION["video_scenes"]
                ],
            },
        }
        message = SimpleNamespace(
            content=json.dumps(content),
            reasoning_content=None,
        )
        response = SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=message,
                    finish_reason="stop",
                    index=0,
                )
            ]
        )
        client = Mock()
        client.chat.completions_v2 = Mock(return_value=response)
        get_client.return_value = client

        request = ContentRequest(
            occasion="New Year gifting",
            profile=PUBLIC_PROFILE,
            idea=AdIdea(
                title="Gift the glow",
                reason="Fits New Year gifting.",
            ),
        )
        result = generate_ad_content(request)

        self.assertIsNotNone(result.creative_direction)
        self.assertEqual(result.creative_direction.headline, "Light up the year")
        self.assertEqual(result.creative_direction.palette, "amber")
        self.assertEqual(result.creative_direction.poster_layout, "frame")
        self.assertEqual(len(result.creative_direction.video_scenes), 3)
        self.assertEqual(
            result.creative_direction.video_scenes[0].text,
            "A warm New Year gift",
        )

        client.chat.completions_v2.assert_called_once()
        kwargs = client.chat.completions_v2.call_args.kwargs
        user_message = kwargs["messages"][1]["content"]
        self.assertIn("Jasmine soy wax in a reusable glass jar", user_message)
        self.assertIn("https://instagram.com/meeracandles", user_message)
        self.assertIn("https://shop.example/candles", user_message)
        schema = kwargs["response_format"]["json_schema"]["schema"]
        self.assertIn("creative_direction", schema["required"])
        self.assertEqual(
            schema["properties"]["creative_direction"]["properties"]["video_scenes"][
                "minItems"
            ],
            3,
        )


class LinkPreviewTests(unittest.TestCase):
    def test_blocks_private_local_and_nonstandard_destinations(self):
        with self.assertRaises(HTTPException) as caught:
            validate_public_http_url("ftp://example.com/file")
        self.assertEqual(caught.exception.status_code, 400)

        with self.assertRaises(HTTPException) as caught:
            validate_public_http_url("https://user:pass@example.com/")
        self.assertEqual(caught.exception.status_code, 400)

        with self.assertRaises(HTTPException) as caught:
            validate_public_http_url("https://example.com:8080/")
        self.assertEqual(caught.exception.status_code, 400)

        with patch(
            "backend.services.link_preview.socket.getaddrinfo",
            return_value=[
                (
                    socket.AF_INET,
                    socket.SOCK_STREAM,
                    6,
                    "",
                    ("127.0.0.1", 443),
                )
            ],
        ):
            with self.assertRaises(HTTPException) as caught:
                validate_public_http_url("https://localhost.example/")
        self.assertEqual(caught.exception.status_code, 400)
        self.assertIn("Private", caught.exception.detail)

    def test_extracts_json_ld_product_metadata(self):
        html = """
        <html>
          <head>
            <title>Fallback title</title>
            <script type="application/ld+json">
              {"@type": "Product", "name": "Jasmine Soy Candle",
               "description": "Soy wax candle in a reusable glass jar"}
            </script>
          </head>
          <body><p>Ignored body text</p></body>
        </html>
        """
        preview = _extract_preview(html, "https://shop.example/candles")
        self.assertEqual(preview["title"], "Jasmine Soy Candle")
        self.assertEqual(
            preview["description"],
            "Soy wax candle in a reusable glass jar",
        )

    def test_fetches_public_page_metadata_without_scraping_private_profiles(self):
        class FakeHeaders(dict):
            def get_content_charset(self):
                return "utf-8"

        class FakeResponse:
            headers = FakeHeaders(
                {"Content-Type": "text/html; charset=utf-8"}
            )

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def geturl(self):
                return "https://shop.example/candles"

            def read(self, limit):
                return (
                    b"<html><head><title>Handmade Candles</title>"
                    b"<meta property='og:description' content='Jasmine soy wax candles'>"
                    b"</head></html>"
                )[:limit]

        class FakeOpener:
            def open(self, request, timeout):
                return FakeResponse()

        with patch(
            "backend.services.link_preview.socket.getaddrinfo",
            return_value=[
                (
                    socket.AF_INET,
                    socket.SOCK_STREAM,
                    6,
                    "",
                    ("93.184.216.34", 443),
                )
            ],
        ), patch(
            "backend.services.link_preview.urllib.request.build_opener",
            return_value=FakeOpener(),
        ):
            preview = fetch_link_preview("https://shop.example/candles")

        self.assertEqual(preview["title"], "Handmade Candles")
        self.assertEqual(preview["description"], "Jasmine soy wax candles")

    def test_endpoint_returns_validation_error_for_private_host(self):
        client = TestClient(app)
        with patch(
            "backend.services.link_preview.socket.getaddrinfo",
            return_value=[
                (
                    socket.AF_INET,
                    socket.SOCK_STREAM,
                    6,
                    "",
                    ("10.0.0.5", 443),
                )
            ],
        ):
            response = client.post(
                "/api/link-preview",
                json={"url": "https://internal.example/"},
            )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Private", response.json()["detail"])


class MultiSceneVideoTests(unittest.TestCase):
    @patch("backend.services.video_ad.subprocess.run")
    def test_builds_multi_scene_filter_with_three_overlays(self, run_mock):
        commands = []

        def fake_run(command, **kwargs):
            commands.append(command)
            Path(command[-1]).write_bytes(b"fake-mp4-bytes")
            return SimpleNamespace(returncode=0, stdout="", stderr=b"")

        run_mock.side_effect = fake_run
        result = create_video_ad(
            photo_bytes=b"fake-photo",
            photo_content_type="image/png",
            overlay_bytes_list=[b"overlay-1", b"overlay-2", b"overlay-3"],
        )
        self.assertEqual(result, b"fake-mp4-bytes")
        self.assertEqual(len(commands), 1)
        command = commands[0]
        filter_value = command[command.index("-filter_complex") + 1]
        self.assertIn("split=3", filter_value)
        self.assertIn("concat=n=3", filter_value)
        self.assertEqual(filter_value.count("zoompan"), 3)
        self.assertEqual(command.count("-loop"), 4)
        self.assertIn("8.00", command)

    def test_rejects_more_than_four_scenes(self):
        with self.assertRaises(HTTPException) as caught:
            create_video_ad(
                photo_bytes=b"fake-photo",
                photo_content_type="image/png",
                overlay_bytes_list=[b"one", b"two", b"three", b"four", b"five"],
            )
        self.assertEqual(caught.exception.status_code, 400)
        self.assertIn("at most 4", caught.exception.detail)


if __name__ == "__main__":
    unittest.main()
