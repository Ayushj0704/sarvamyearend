"""Tests for manual social insights, Canva OAuth and mocked Canva handoff."""

from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import socket
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi.testclient import TestClient
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

from backend.api import canva as canva_api
from backend.api import social as social_api
from backend.main import app
from backend.schemas import AdIdea, ContentRequest, ProjectProfile
from backend.services import social_insights
from backend.services.ad_workshop import generate_ad_content
from backend.services.canva import (
    CanvaClient,
    CanvaConfig,
    CanvaError,
    build_authorize_url,
    generate_pkce_pair,
    get_canva_config,
    sanitize_return_to,
)
from backend.services.pptx_poster import build_layered_poster_pptx
from backend.services.secure_session import decrypt_json, encrypt_json

PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII="
)
VIDEO_BYTES = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"

PUBLIC_IP = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]

SOCIAL_PROFILE = {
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
    "social_insights": [
        {
            "platform": "instagram",
            "handle": "meeracandles",
            "profile_url": "https://instagram.com/meeracandles",
            "summary": "Home bakers in Pune ask about gift wrapping and festive candles.",
            "source": "manual",
            "fetched_at": "2026-01-01T00:00:00Z",
            "expires_at": "2026-01-08T00:00:00Z",
        }
    ],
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

CANVA_BASE_ENV = {
    "CANVA_CLIENT_ID": "client-id",
    "CANVA_CLIENT_SECRET": "client-secret",
    "CANVA_REDIRECT_URI": "https://autoad.example/api/canva/oauth/callback",
    "CANVA_TOKEN_SECRET": "test-token-secret-long-enough",
    "CANVA_API_BASE": "https://api.canva.test/rest",
    "CANVA_AUTHORIZE_URL": "https://www.canva.test/oauth/authorize",
    "CANVA_SCOPES": "asset:read asset:write design:content:write design:meta:read",
    "CANVA_VIDEO_TEMPLATE_ID": "",
    "CANVA_VIDEO_FIELD_MAP": "",
    "CANVA_POLL_ATTEMPTS": "2",
    "CANVA_POLL_INTERVAL_SECONDS": "0",
    "CANVA_COOKIE_SECURE": "false",
}


def canva_env(**overrides: str) -> dict[str, str]:
    env = dict(CANVA_BASE_ENV)
    env.update(overrides)
    return env


def _set_session_cookie(client: TestClient, config: CanvaConfig) -> None:
    session = {
        "access_token": "access-token-secret",
        "refresh_token": "refresh-token-secret",
        "token_type": "Bearer",
        "scope": "asset:write",
        "expires_at": 4102444800,
    }
    client.cookies.set(
        canva_api.SESSION_COOKIE,
        encrypt_json(session, config.token_secret),
        path="/api/canva",
    )


class SocialPreviewApiTests(unittest.TestCase):
    def setUp(self) -> None:
        social_insights.clear_preview_cache()
        social_api.social_preview_limiter.reset()
        self.client = TestClient(app)

    def test_private_and_private_resolution_urls_are_rejected(self):
        response = self.client.post(
            "/api/social-preview",
            json={
                "platform": "instagram",
                "url": "http://127.0.0.1/profile",
                "manual_text": "",
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Private", response.json()["detail"])

        with patch(
            "backend.services.link_preview.socket.getaddrinfo",
            return_value=[
                (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.5", 443))
            ],
        ):
            response = self.client.post(
                "/api/social-preview",
                json={
                    "platform": "linkedin",
                    "url": "https://rebind.example/company/demo",
                    "manual_text": "Public wellness studio for new parents.",
                },
            )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Private", response.json()["detail"])

    def test_all_four_blocked_platforms_use_manual_fallback_without_fetching(self):
        urls = {
            "instagram": ("https://www.instagram.com/meeracandles/", "meeracandles"),
            "linkedin": ("https://www.linkedin.com/company/meera-candles/", "meera-candles"),
            "x": ("https://x.com/meeracandles", "meeracandles"),
            "tiktok": ("https://www.tiktok.com/@meeracandles", "meeracandles"),
        }
        with (
            patch("backend.services.link_preview.socket.getaddrinfo", return_value=PUBLIC_IP),
            patch("backend.services.link_preview.urllib.request.urlopen") as urlopen,
        ):
            for platform, (url, handle) in urls.items():
                social_api.social_preview_limiter.reset()
                response = self.client.post(
                    "/api/social-preview",
                    json={
                        "platform": platform,
                        "url": url,
                        "manual_text": f"Owner notes for {platform} audience.",
                    },
                )
                self.assertEqual(response.status_code, 200, response.text)
                data = response.json()
                self.assertTrue(data["blocked"])
                self.assertTrue(data["fallback_used"])
                self.assertEqual(data["status"], "manual")
                self.assertEqual(data["insight"]["platform"], platform)
                self.assertEqual(data["insight"]["handle"], handle)
                self.assertEqual(data["insight"]["source"], "blocked_platform_fallback")
                self.assertEqual(
                    data["insight"]["summary"], f"Owner notes for {platform} audience."
                )
                self.assertIn("does not scrape", data["message"])
        urlopen.assert_not_called()

    def test_blocked_platform_without_notes_asks_for_manual_input(self):
        with patch(
            "backend.services.link_preview.socket.getaddrinfo",
            return_value=PUBLIC_IP,
        ):
            response = self.client.post(
                "/api/social-preview",
                json={
                    "platform": "instagram",
                    "url": "https://instagram.com/meeracandles",
                    "manual_text": "",
                },
            )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "manual_required")
        self.assertIsNone(data["insight"])
        self.assertTrue(data["blocked"])
        self.assertIn("Paste", data["message"])

    def test_mismatched_platform_link_is_rejected(self):
        with patch(
            "backend.services.link_preview.socket.getaddrinfo",
            return_value=PUBLIC_IP,
        ):
            response = self.client.post(
                "/api/social-preview",
                json={
                    "platform": "instagram",
                    "url": "https://www.linkedin.com/company/example",
                    "manual_text": "",
                },
            )
        self.assertEqual(response.status_code, 400)
        self.assertIn("LinkedIn", response.json()["detail"])

    def test_manual_only_insight_and_cache_ttl(self):
        fixed = datetime(2026, 2, 1, 10, 0, tzinfo=timezone.utc)
        with (
            patch("backend.services.social_insights._now", return_value=fixed),
            patch(
                "backend.services.link_preview.socket.getaddrinfo",
                return_value=PUBLIC_IP,
            ),
        ):
            first = social_insights.resolve_social_preview(
                platform="x",
                url="https://x.com/meeracandles",
                manual_text="  Replies come from founders in Jaipur.  ",
            )
            self.assertEqual(first.cache, "miss")
            self.assertEqual(first.insight.summary, "Replies come from founders in Jaipur.")
            self.assertEqual(first.insight.source, "blocked_platform_fallback")

        with (
            patch(
                "backend.services.social_insights._now",
                return_value=fixed + timedelta(seconds=30),
            ),
            patch(
                "backend.services.link_preview.socket.getaddrinfo",
                return_value=PUBLIC_IP,
            ),
        ):
            second = social_insights.resolve_social_preview(
                platform="x",
                url="https://x.com/meeracandles",
                manual_text="Replies come from founders in Jaipur.",
            )
            self.assertEqual(second.cache, "hit")
            self.assertEqual(second.fetched_at, first.fetched_at)

        with (
            patch(
                "backend.services.social_insights._now",
                return_value=fixed + timedelta(seconds=601),
            ),
            patch(
                "backend.services.link_preview.socket.getaddrinfo",
                return_value=PUBLIC_IP,
            ),
        ):
            third = social_insights.resolve_social_preview(
                platform="x",
                url="https://x.com/meeracandles",
                manual_text="Replies come from founders in Jaipur.",
            )
            self.assertEqual(third.cache, "miss")
            self.assertNotEqual(third.fetched_at, first.fetched_at)

    def test_social_preview_rate_limit_returns_retry_after(self):
        from backend.services.rate_limit import RateLimiter

        limiter = RateLimiter(limit=2, window_seconds=60)
        with patch.object(social_api, "social_preview_limiter", limiter):
            payload = {
                "platform": "tiktok",
                "url": "",
                "manual_text": "Short recipe videos for busy parents.",
            }
            first = self.client.post("/api/social-preview", json=payload)
            second = self.client.post("/api/social-preview", json=payload)
            third = self.client.post("/api/social-preview", json=payload)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(third.status_code, 429)
        self.assertIn("Retry-After", third.headers)
        self.assertIn("Too many", third.json()["detail"])

    def test_social_insights_feed_prompt_and_profile_normalizes(self):
        profile = ProjectProfile.model_validate(
            {
                **SOCIAL_PROFILE,
                "social_insights": [
                    *SOCIAL_PROFILE["social_insights"],
                    {"platform": "instagram", "summary": "Duplicate should drop."},
                    {"platform": "tiktok", "summary": "   "},
                ],
            }
        )
        self.assertEqual(len(profile.social_insights), 1)
        self.assertEqual(profile.social_insights[0].platform, "instagram")

        content = {
            "instagram_caption": "Light up the new year with handmade soy candles.",
            "whatsapp_message": "Planning a New Year gift? Our candle sets are ready.",
            "video_script": "1. Show the candle.\n2. Light it.\n3. Show the glass jar.",
            "voiceover_script": "Light up the new year with handmade soy candles.",
            "creative_direction": CREATIVE_DIRECTION,
        }
        message = SimpleNamespace(content=json.dumps(content), reasoning_content=None)
        response = SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=message, finish_reason="stop", index=0
                )
            ]
        )
        client = MagicMock()
        client.chat.completions_v2.return_value = response
        request = ContentRequest(
            occasion="New Year gifting",
            profile=profile,
            idea=AdIdea(title="Gift the glow", reason="Fits New Year gifting."),
        )
        with patch("backend.services.ad_workshop.get_client", return_value=client):
            generate_ad_content(request)
        kwargs = client.chat.completions_v2.call_args.kwargs
        user_message = kwargs["messages"][1]["content"]
        self.assertIn("Home bakers in Pune ask about gift wrapping", user_message)
        self.assertIn("saved_profile.social_insights", kwargs["messages"][0]["content"])


class CanvaOAuthTests(unittest.TestCase):
    def test_config_pkce_authorize_url_and_return_to_validation(self):
        with patch.dict(os.environ, canva_env(), clear=False):
            config = get_canva_config()
        self.assertTrue(config.configured)
        self.assertIn("asset:write", config.scopes)
        verifier, challenge = generate_pkce_pair()
        self.assertGreaterEqual(len(verifier), 43)
        expected = (
            base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest())
            .rstrip(b"=")
            .decode("ascii")
        )
        self.assertEqual(challenge, expected)
        url = build_authorize_url(config, state="state123", challenge=challenge)
        parsed = urlparse(url)
        query = parse_qs(parsed.query)
        self.assertEqual(query["client_id"], ["client-id"])
        self.assertEqual(query["response_type"], ["code"])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(query["scope"][0], " ".join(config.scopes))
        self.assertEqual(query["redirect_uri"], [config.redirect_uri])
        self.assertEqual(sanitize_return_to("https://evil.example/"), "/projects")
        self.assertEqual(sanitize_return_to("//evil.example/"), "/projects")
        self.assertEqual(sanitize_return_to("/projects/p1/ads/a1?tab=media"), "/projects/p1/ads/a1?tab=media")

    def test_status_unconfigured_and_oauth_start_rejected(self):
        unconfigured = canva_env(
            CANVA_CLIENT_ID="",
            CANVA_CLIENT_SECRET="",
            CANVA_REDIRECT_URI="",
            CANVA_TOKEN_SECRET="",
        )
        with patch.dict(os.environ, unconfigured, clear=False):
            client = TestClient(app)
            status = client.get("/api/canva/status")
            start = client.post("/api/canva/oauth/start", json={"return_to": "/projects"})
        self.assertEqual(status.status_code, 200)
        self.assertIn("no-store", status.headers.get("cache-control", ""))
        self.assertFalse(status.json()["configured"])
        self.assertFalse(status.json()["connected"])
        self.assertIn("CANVA_CLIENT_ID", status.json()["missing"])
        self.assertEqual(start.status_code, 503)
        self.assertIn("not configured", start.json()["detail"])

    def test_oauth_start_callback_and_encrypted_session_cookie(self):
        with patch.dict(os.environ, canva_env(), clear=False):
            client = TestClient(app)
            start = client.post(
                "/api/canva/oauth/start",
                json={"return_to": "/projects/p1/ads/a1?tab=media"},
            )
            self.assertEqual(start.status_code, 200)
            authorize_url = start.json()["authorize_url"]
            start_url = urlparse(start.json()["start_url"])
            self.assertEqual(start_url.scheme, "https")
            self.assertEqual(start_url.netloc, "autoad.example")
            self.assertEqual(start_url.path, "/api/canva/oauth/start")
            self.assertEqual(
                parse_qs(start_url.query)["return_to"],
                ["/projects/p1/ads/a1?tab=media"],
            )
            query = parse_qs(urlparse(authorize_url).query)
            state = query["state"][0]
            challenge = query["code_challenge"][0]

            oauth_cookie = client.cookies.get(canva_api.OAUTH_COOKIE)
            self.assertTrue(oauth_cookie)
            self.assertNotIn("code_verifier", oauth_cookie)
            oauth_payload = decrypt_json(
                oauth_cookie, "test-token-secret-long-enough"
            )
            self.assertEqual(oauth_payload["state"], state)
            self.assertEqual(
                oauth_payload["return_to"], "/projects/p1/ads/a1?tab=media"
            )
            verifier = oauth_payload["code_verifier"]
            computed = (
                base64.urlsafe_b64encode(
                    hashlib.sha256(verifier.encode("ascii")).digest()
                )
                .rstrip(b"=")
                .decode("ascii")
            )
            self.assertEqual(challenge, computed)

            mismatch = client.get(
                "/api/canva/oauth/callback",
                params={"code": "auth-code", "state": "wrong-state"},
            )
            self.assertEqual(mismatch.status_code, 400)

            fake_client = MagicMock()
            fake_client.exchange_code.return_value = {
                "access_token": "new-access-token",
                "refresh_token": "new-refresh-token",
                "expires_in": 3600,
                "token_type": "Bearer",
                "scope": "asset:write",
            }
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                callback = client.get(
                    "/api/canva/oauth/callback",
                    params={"code": "auth-code", "state": state},
                    follow_redirects=False,
                )
            self.assertEqual(callback.status_code, 302)
            self.assertIn("canva=connected", callback.headers["location"])
            self.assertIn("/projects/p1/ads/a1?", callback.headers["location"])
            self.assertIn("no-store", callback.headers.get("cache-control", ""))
            fake_client.exchange_code.assert_called_once_with("auth-code", verifier)

            session_cookie = client.cookies.get(canva_api.SESSION_COOKIE)
            self.assertTrue(session_cookie)
            self.assertNotIn("new-access-token", session_cookie)
            session = decrypt_json(
                session_cookie, "test-token-secret-long-enough"
            )
            self.assertEqual(session["access_token"], "new-access-token")
            self.assertEqual(session["refresh_token"], "new-refresh-token")
            self.assertGreater(session["expires_at"], 0)

            status = client.get("/api/canva/status")
            self.assertEqual(status.status_code, 200)
            self.assertTrue(status.json()["configured"])
            self.assertTrue(status.json()["connected"])
            self.assertFalse(status.json()["expired"])

    def test_oauth_start_uses_callback_origin_and_allows_loopback_http(self):
        env = canva_env(
            CANVA_REDIRECT_URI="http://localhost:8000/api/canva/oauth/callback",
            CANVA_COOKIE_SECURE="true",
        )
        with patch.dict(os.environ, env, clear=False):
            client = TestClient(app, base_url="http://localhost:8000")
            start = client.post(
                "/api/canva/oauth/start",
                json={"return_to": "/projects/p1/ads/a1"},
            )
            redirect = client.get(
                "/api/canva/oauth/start",
                params={"return_to": "/projects/p1/ads/a1"},
                follow_redirects=False,
            )
        self.assertEqual(start.status_code, 200)
        self.assertEqual(
            start.json()["start_url"],
            "http://localhost:8000/api/canva/oauth/start?return_to=%2Fprojects%2Fp1%2Fads%2Fa1",
        )
        self.assertEqual(redirect.status_code, 302)
        self.assertIn("https://www.canva.test/oauth/authorize?", redirect.headers["location"])
        set_cookie = redirect.headers.get("set-cookie", "").lower()
        self.assertIn("autoad_canva_oauth=", set_cookie)
        self.assertNotIn("; secure", set_cookie)

    def test_plain_http_lan_host_never_gets_secure_canva_cookies(self):
        env = canva_env(
            CANVA_REDIRECT_URI="http://192.168.1.20:8000/api/canva/oauth/callback",
            CANVA_COOKIE_SECURE="true",
        )
        fake_client = MagicMock()
        fake_client.exchange_code.return_value = {
            "access_token": "lan-access-token",
            "refresh_token": "lan-refresh-token",
            "expires_in": 3600,
            "token_type": "Bearer",
            "scope": "asset:write",
        }
        with patch.dict(os.environ, env, clear=False):
            client = TestClient(app, base_url="http://192.168.1.20:8000")
            start = client.post(
                "/api/canva/oauth/start",
                json={"return_to": "/projects/p1/ads/a1"},
            )
            self.assertEqual(start.status_code, 200)
            start_cookie = start.headers.get("set-cookie", "").lower()
            self.assertIn("autoad_canva_oauth=", start_cookie)
            self.assertNotIn("; secure", start_cookie)
            self.assertTrue(
                start.json()["start_url"].startswith(
                    "http://192.168.1.20:8000/api/canva/oauth/start"
                )
            )
            state = parse_qs(urlparse(start.json()["authorize_url"]).query)["state"][0]
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                callback = client.get(
                    "/api/canva/oauth/callback",
                    params={"code": "lan-code", "state": state},
                    follow_redirects=False,
                )
            self.assertEqual(callback.status_code, 302)
            self.assertIn("canva=connected", callback.headers["location"])
            session_cookie = callback.headers.get("set-cookie", "").lower()
            self.assertIn("autoad_canva_session=", session_cookie)
            self.assertNotIn("; secure", session_cookie)
            status = client.get("/api/canva/status")
            self.assertEqual(status.status_code, 200)
            self.assertTrue(status.json()["connected"])
            self.assertIn("no-store", status.headers.get("cache-control", ""))

    def test_expired_session_refreshes_and_disconnect_clears_cookie(self):
        with patch.dict(os.environ, canva_env(), clear=False):
            client = TestClient(app)
            config = get_canva_config()
            expired = {
                "access_token": "old-access",
                "refresh_token": "old-refresh",
                "token_type": "Bearer",
                "scope": "asset:write",
                "expires_at": 1,
            }
            client.cookies.set(
                canva_api.SESSION_COOKIE,
                encrypt_json(expired, config.token_secret),
                path="/api/canva",
            )
            fake_client = MagicMock()
            fake_client.refresh_token.return_value = {
                "access_token": "fresh-access",
                "refresh_token": "fresh-refresh",
                "expires_in": 1800,
                "token_type": "Bearer",
                "scope": "asset:write",
            }
            fake_client.upload_asset.return_value = {"id": "asset-1"}
            fake_client.create_design_from_asset.return_value = {
                "id": "design-1",
                "title": "Poster",
                "edit_url": "https://www.canva.com/design/design-1/edit",
                "view_url": "https://www.canva.com/design/design-1/view",
            }
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                response = client.post(
                    "/api/canva/import/poster",
                    data={
                        "spec": json.dumps(
                            {"title": "Poster", "layout": "poster", "language": "en"}
                        )
                    },
                    files={"png": ("poster.png", PNG_BYTES, "image/png")},
                )
            self.assertEqual(response.status_code, 200, response.text)
            fake_client.refresh_token.assert_called_once_with("old-refresh")
            refreshed_cookie = response.cookies.get(canva_api.SESSION_COOKIE)
            self.assertTrue(refreshed_cookie)
            session = decrypt_json(refreshed_cookie, config.token_secret)
            self.assertEqual(session["access_token"], "fresh-access")

            disconnect = client.post("/api/canva/disconnect")
            self.assertEqual(disconnect.status_code, 200)
            self.assertFalse(disconnect.json()["connected"])


class CanvaPosterAndPptxTests(unittest.TestCase):
    def _post_poster(
        self,
        fake_client: MagicMock,
        *,
        include_photo: bool = True,
        spec: dict | None = None,
    ):
        with patch.dict(os.environ, canva_env(), clear=False):
            client = TestClient(app, base_url="http://testserver")
            config = get_canva_config()
            _set_session_cookie(client, config)
            files = {"png": ("poster.png", PNG_BYTES, "image/png")}
            if include_photo:
                files["photo"] = ("photo.png", PNG_BYTES, "image/png")
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                return client.post(
                    "/api/canva/import/poster",
                    data={
                        "spec": json.dumps(
                            spec
                            or {
                                "title": "Meera Candles poster",
                                "layout": "frame",
                                "palette": "amber",
                                "language": "en",
                                "business_name": "Meera Candles",
                                "occasion": "New Year gifting",
                                "headline": "Light up the year",
                                "subheadline": "Handmade soy candles in glass jars",
                                "cta": "Explore the gift set",
                            }
                        )
                    },
                    files=files,
                )

    def test_layered_pptx_generator_has_editable_text_and_photo_layers(self):
        spec = {
            "layout": "frame",
            "palette": "amber",
            "language": "hi",
            "business_name": "Meera Candles",
            "occasion": "New Year gifting",
            "headline": "Light up the year",
            "subheadline": "Handmade soy candles in glass jars",
            "cta": "Explore the gift set",
        }
        for layout in ("poster", "frame", "split"):
            data = build_layered_poster_pptx({**spec, "layout": layout}, PNG_BYTES)
            presentation = Presentation(io.BytesIO(data))
            self.assertEqual(len(presentation.slides), 1)
            shapes = list(presentation.slides[0].shapes)
            pictures = [
                shape for shape in shapes if shape.shape_type == MSO_SHAPE_TYPE.PICTURE
            ]
            texts = [
                shape.text_frame.text
                for shape in shapes
                if getattr(shape, "has_text_frame", False)
            ]
            self.assertEqual(len(pictures), 1)
            self.assertIn("Light up the year", texts)
            self.assertIn("Handmade soy candles in glass jars", texts)
            self.assertIn("Explore the gift set", texts)

    def test_poster_always_uploads_ai_png_as_image_layer(self):
        fake_client = MagicMock()
        fake_client.upload_asset.return_value = {"id": "asset-ai-png"}
        fake_client.create_design_from_asset.return_value = {
            "id": "design-ai-poster",
            "title": "Meera Candles poster",
            "edit_url": "https://www.canva.com/design/design-ai-poster/edit",
            "view_url": "https://www.canva.com/design/design-ai-poster/view",
        }
        response = self._post_poster(fake_client)
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["method"], "png")
        self.assertFalse(data["fallback"])
        self.assertEqual(
            data["edit_url"],
            "https://www.canva.com/design/design-ai-poster/edit",
        )
        self.assertIn("AI poster", data["message"])
        self.assertIn("Canva tools", data["message"])
        fake_client.import_design.assert_not_called()
        fake_client.upload_asset.assert_called_once()
        upload_args = fake_client.upload_asset.call_args.args
        self.assertEqual(upload_args[0], "access-token-secret")
        self.assertEqual(upload_args[1], PNG_BYTES)
        self.assertEqual(
            fake_client.upload_asset.call_args.kwargs["name"],
            "Meera Candles poster poster.png",
        )
        fake_client.create_design_from_asset.assert_called_once_with(
            "access-token-secret",
            asset_id="asset-ai-png",
            title="Meera Candles poster",
            width=1080,
            height=1080,
        )

    def test_poster_without_photo_uses_png_asset_design(self):
        fake_client = MagicMock()
        fake_client.upload_asset.return_value = {"id": "png-asset"}
        fake_client.create_design_from_asset.return_value = {
            "id": "design-png",
            "title": "PNG poster",
            "edit_url": "https://www.canva.com/design/design-png/edit",
            "view_url": "https://www.canva.com/design/design-png/view",
        }
        response = self._post_poster(fake_client, include_photo=False)
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["method"], "png")
        self.assertFalse(data["fallback"])
        fake_client.import_design.assert_not_called()
        upload_kwargs = fake_client.upload_asset.call_args.kwargs
        self.assertEqual(upload_kwargs["name"], "Meera Candles poster poster.png")
        fake_client.create_design_from_asset.assert_called_once_with(
            "access-token-secret",
            asset_id="png-asset",
            title="Meera Candles poster",
            width=1080,
            height=1080,
        )

    def test_poster_never_builds_legacy_pptx_and_ignores_photo_field(self):
        fake_client = MagicMock()
        fake_client.upload_asset.return_value = {"id": "png-asset"}
        fake_client.create_design_from_asset.return_value = {
            "id": "design-png",
            "title": "Meera Candles poster",
            "edit_url": "https://www.canva.com/design/design-png/edit",
            "view_url": "",
        }
        with patch.dict(os.environ, canva_env(), clear=False):
            client = TestClient(app, base_url="http://testserver")
            config = get_canva_config()
            _set_session_cookie(client, config)
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                response = client.post(
                    "/api/canva/import/poster",
                    data={
                        "spec": json.dumps(
                            {
                                "title": "Meera Candles poster",
                                "layout": "frame",
                                "palette": "amber",
                                "language": "en",
                                "business_name": "Meera Candles",
                                "occasion": "New Year gifting",
                                "headline": "Light up the year",
                            }
                        )
                    },
                    files={
                        "png": ("poster.png", PNG_BYTES, "image/png"),
                        "photo": ("legacy-photo.png", PNG_BYTES, "image/png"),
                    },
                )
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["method"], "png")
        self.assertFalse(data["fallback"])
        fake_client.import_design.assert_not_called()
        fake_client.upload_asset.assert_called_once()
        self.assertEqual(fake_client.upload_asset.call_args.args[1], PNG_BYTES)
        fake_client.create_design_from_asset.assert_called_once()

    def test_poster_rejects_invalid_png_and_requires_connection(self):
        fake_client = MagicMock()
        response = self._post_poster_with_files(
            fake_client,
            {"png": ("poster.png", b"not-a-png", "image/png")},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("PNG", response.json()["detail"])

        with patch.dict(os.environ, canva_env(), clear=False):
            client = TestClient(app)
            response = client.post(
                "/api/canva/import/poster",
                data={"spec": "{}"},
                files={"png": ("poster.png", PNG_BYTES, "image/png")},
            )
        self.assertEqual(response.status_code, 401)
        self.assertIn("Connect Canva", response.json()["detail"])

    def _post_poster_with_files(self, fake_client: MagicMock, files: dict):
        with patch.dict(os.environ, canva_env(), clear=False):
            client = TestClient(app)
            config = get_canva_config()
            _set_session_cookie(client, config)
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                return client.post(
                    "/api/canva/import/poster",
                    data={"spec": json.dumps({"title": "Poster"})},
                    files=files,
                )


class CanvaVideoTests(unittest.TestCase):
    def _post_video(self, fake_client: MagicMock, fields: dict | None = None):
        with patch.dict(os.environ, canva_env(), clear=False):
            client = TestClient(app)
            config = get_canva_config()
            _set_session_cookie(client, config)
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                return client.post(
                    "/api/canva/import/video",
                    data={
                        "spec": json.dumps(
                            {
                                "title": "Meera Candles video",
                                "fields": fields
                                or {
                                    "headline": "Light up the year",
                                    "subheadline": "Handmade soy candles",
                                    "cta": "Shop the gift set",
                                    "business_name": "Meera Candles",
                                },
                            }
                        )
                    },
                    files={"video": ("video.mp4", VIDEO_BYTES, "video/mp4")},
                )

    def test_video_without_brand_template_uploads_asset_and_marks_fallback(self):
        fake_client = MagicMock()
        fake_client.upload_asset.return_value = {"id": "video-asset-1"}
        response = self._post_video(fake_client)
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["method"], "video_asset_fallback")
        self.assertTrue(data["fallback"])
        self.assertEqual(data["edit_url"], "")
        self.assertEqual(data["asset_id"], "video-asset-1")
        self.assertIn("Brand Template", data["message"])
        fake_client.upload_asset.assert_called_once()
        upload_args = fake_client.upload_asset.call_args.args
        self.assertEqual(upload_args[1], VIDEO_BYTES)
        fake_client.create_autofill.assert_not_called()

    def test_video_with_brand_template_creates_autofill_design(self):
        fake_client = MagicMock()
        fake_client.upload_asset.return_value = {"id": "video-asset-1"}
        fake_client.create_autofill.return_value = {
            "id": "autofill-design-1",
            "title": "Meera Candles video",
            "edit_url": "https://www.canva.com/design/autofill-design-1/edit",
            "view_url": "",
        }
        env = canva_env(
            CANVA_VIDEO_TEMPLATE_ID="brand-template-123",
            CANVA_VIDEO_FIELD_MAP=json.dumps(
                {
                    "video": "brand_video",
                    "headline": "brand_headline",
                    "subheadline": "brand_subheadline",
                    "cta": "brand_cta",
                    "business_name": "brand_name",
                }
            ),
        )
        with patch.dict(
            os.environ,
            env,
            clear=False,
        ):
            client = TestClient(app)
            config = get_canva_config()
            _set_session_cookie(client, config)
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                response = client.post(
                    "/api/canva/import/video",
                    data={
                        "spec": json.dumps(
                            {
                                "title": "Meera Candles video",
                                "fields": {
                                    "headline": "Light up the year",
                                    "subheadline": "Handmade soy candles",
                                    "cta": "Shop the gift set",
                                    "business_name": "Meera Candles",
                                },
                            }
                        )
                    },
                    files={"video": ("video.mp4", VIDEO_BYTES, "video/mp4")},
                )
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["method"], "video_template")
        self.assertFalse(data["fallback"])
        self.assertEqual(
            data["edit_url"], "https://www.canva.com/design/autofill-design-1/edit"
        )
        kwargs = fake_client.create_autofill.call_args.kwargs
        self.assertEqual(kwargs["template_id"], "brand-template-123")
        self.assertEqual(
            kwargs["data"]["brand_video"],
            {"type": "video", "asset_id": "video-asset-1"},
        )
        self.assertEqual(
            kwargs["data"]["brand_headline"],
            {"type": "text", "text": "Light up the year"},
        )
        self.assertEqual(
            kwargs["data"]["brand_name"],
            {"type": "text", "text": "Meera Candles"},
        )

    def test_video_autofill_failure_falls_back_after_upload(self):
        fake_client = MagicMock()
        fake_client.upload_asset.return_value = {"id": "video-asset-1"}
        fake_client.create_autofill.side_effect = CanvaError(
            "Brand templates require Canva Pro",
            status_code=422,
            code="autofill_unavailable",
        )
        env = canva_env(
            CANVA_VIDEO_TEMPLATE_ID="brand-template-123",
            CANVA_VIDEO_FIELD_MAP='{"video":"video","headline":"headline"}',
        )
        with patch.dict(os.environ, env, clear=False):
            client = TestClient(app, base_url="http://testserver")
            config = get_canva_config()
            _set_session_cookie(client, config)
            with patch.object(canva_api, "CanvaClient", return_value=fake_client):
                response = client.post(
                    "/api/canva/import/video",
                    data={"spec": json.dumps({"title": "Video"})},
                    files={"video": ("video.mp4", VIDEO_BYTES, "video/mp4")},
                )
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertEqual(data["method"], "video_asset_fallback")
        self.assertTrue(data["fallback"])
        self.assertEqual(data["asset_id"], "video-asset-1")
        self.assertIn("Brand Template", data["message"])
        fake_client.create_autofill.assert_called_once()


class CanvaRestClientTests(unittest.TestCase):
    def test_oauth_token_request_uses_basic_auth_and_form_body(self):
        captured = []

        def handler(request: httpx.Request) -> httpx.Response:
            captured.append(request)
            return httpx.Response(
                200,
                json={
                    "access_token": "token-1",
                    "refresh_token": "refresh-1",
                    "expires_in": 3600,
                    "token_type": "Bearer",
                    "scope": "asset:write",
                },
            )

        config = CanvaConfig(
            client_id="client-id",
            client_secret="client-secret",
            redirect_uri="https://autoad.example/api/canva/oauth/callback",
            token_secret="secret-long-enough",
            api_base="https://api.canva.test/rest",
        )
        with CanvaClient(config, transport=httpx.MockTransport(handler)) as client:
            result = client.exchange_code("auth-code", "verifier-123")
        self.assertEqual(result["access_token"], "token-1")
        request = captured[0]
        self.assertEqual(request.method, "POST")
        self.assertEqual(str(request.url), "https://api.canva.test/rest/v1/oauth/token")
        self.assertEqual(
            request.headers["authorization"],
            "Basic " + base64.b64encode(b"client-id:client-secret").decode("ascii"),
        )
        form = parse_qs(request.content.decode("utf-8"))
        self.assertEqual(form["grant_type"], ["authorization_code"])
        self.assertEqual(form["code"], ["auth-code"])
        self.assertEqual(form["code_verifier"], ["verifier-123"])
        self.assertEqual(
            form["redirect_uri"], ["https://autoad.example/api/canva/oauth/callback"]
        )

    def test_asset_upload_polls_and_design_import_and_autofill_payloads(self):
        requests: list[httpx.Request] = []

        def handler(request: httpx.Request) -> httpx.Response:
            requests.append(request)
            path = request.url.path
            if path == "/rest/v1/asset-uploads" and request.method == "POST":
                return httpx.Response(
                    202,
                    json={
                        "job": {
                            "id": "upload-job-1",
                            "status": "in_progress",
                        }
                    },
                )
            if path == "/rest/v1/asset-uploads/upload-job-1":
                return httpx.Response(
                    200,
                    json={
                        "job": {
                            "id": "upload-job-1",
                            "status": "success",
                            "asset": {"id": "asset-123"},
                        }
                    },
                )
            if path == "/rest/v1/designs":
                return httpx.Response(
                    200,
                    json={
                        "design": {
                            "id": "design-123",
                            "title": "Poster",
                            "urls": {
                                "edit_url": "https://www.canva.com/design/design-123/edit",
                                "view_url": "https://www.canva.com/design/design-123/view",
                            },
                        }
                    },
                )
            if path == "/rest/v1/imports":
                return httpx.Response(
                    202,
                    json={"job": {"id": "import-job-1", "status": "in_progress"}},
                )
            if path == "/rest/v1/imports/import-job-1":
                return httpx.Response(
                    200,
                    json={
                        "job": {
                            "id": "import-job-1",
                            "status": "success",
                            "result": {
                                "designs": [
                                    {
                                        "id": "import-design-1",
                                        "title": "Imported",
                                        "urls": {
                                            "edit_url": "https://www.canva.com/design/import-design-1/edit",
                                            "view_url": "",
                                        },
                                    }
                                ]
                            },
                        }
                    },
                )
            if path == "/rest/v1/autofills":
                return httpx.Response(
                    202,
                    json={"job": {"id": "autofill-job-1", "status": "in_progress"}},
                )
            if path == "/rest/v1/autofills/autofill-job-1":
                return httpx.Response(
                    200,
                    json={
                        "job": {
                            "id": "autofill-job-1",
                            "status": "success",
                            "result": {
                                "design": {
                                    "id": "autofill-design-1",
                                    "title": "Video",
                                    "urls": {
                                        "edit_url": "https://www.canva.com/design/autofill-design-1/edit",
                                        "view_url": "",
                                    },
                                }
                            },
                        }
                    },
                )
            return httpx.Response(404, json={"code": "not_found", "message": "Not found"})

        config = CanvaConfig(
            client_id="client-id",
            client_secret="client-secret",
            redirect_uri="https://autoad.example/api/canva/oauth/callback",
            token_secret="secret-long-enough",
            api_base="https://api.canva.test/rest",
            poll_attempts=2,
            poll_interval_seconds=0,
        )
        with CanvaClient(config, transport=httpx.MockTransport(handler)) as client:
            asset = client.upload_asset("token", PNG_BYTES, name="Poster design")
            self.assertEqual(asset["id"], "asset-123")
            design = client.create_design_from_asset(
                "token", asset_id="asset-123", title="Poster"
            )
            self.assertEqual(
                design["edit_url"], "https://www.canva.com/design/design-123/edit"
            )
            imported = client.import_design(
                "token",
                b"PK\x03\x04data",
                title="Editable poster",
                mime_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
            )
            self.assertEqual(
                imported["edit_url"],
                "https://www.canva.com/design/import-design-1/edit",
            )
            autofilled = client.create_autofill(
                "token",
                template_id="template-1",
                title="Video",
                data={"video": {"type": "video", "asset_id": "asset-123"}},
            )
            self.assertEqual(
                autofilled["edit_url"],
                "https://www.canva.com/design/autofill-design-1/edit",
            )

        upload_request = requests[0]
        self.assertEqual(upload_request.headers["content-type"], "application/octet-stream")
        self.assertEqual(upload_request.headers["authorization"], "Bearer token")
        metadata = json.loads(upload_request.headers["asset-upload-metadata"])
        self.assertEqual(
            base64.b64decode(metadata["name_base64"]).decode("utf-8"), "Poster design"
        )
        self.assertEqual(upload_request.content, PNG_BYTES)

        design_request = next(r for r in requests if r.url.path == "/rest/v1/designs")
        body = json.loads(design_request.content)
        self.assertEqual(body["type"], "type_and_asset")
        self.assertEqual(
            body["design_type"], {"type": "custom", "width": 1080, "height": 1080}
        )
        self.assertEqual(body["asset_id"], "asset-123")

        import_request = next(r for r in requests if r.url.path == "/rest/v1/imports")
        import_meta = json.loads(import_request.headers["import-metadata"])
        self.assertEqual(
            base64.b64decode(import_meta["title_base64"]).decode("utf-8"),
            "Editable poster",
        )
        self.assertEqual(
            import_meta["mime_type"],
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        )

        autofill_request = next(r for r in requests if r.url.path == "/rest/v1/autofills")
        autofill_body = json.loads(autofill_request.content)
        self.assertEqual(autofill_body["type"], "create_from_brand_template")
        self.assertEqual(autofill_body["brand_template_id"], "template-1")
        self.assertEqual(
            autofill_body["data"]["video"], {"type": "video", "asset_id": "asset-123"}
        )


class CanvaOAuthMismatchTests(unittest.TestCase):
    def test_deployed_host_blocks_loopback_redirect_uri(self):
        env = canva_env(
            CANVA_REDIRECT_URI="http://127.0.0.1:8000/api/canva/oauth/callback"
        )
        headers = {"host": "autoad.vercel.app", "x-forwarded-proto": "https"}
        with patch.dict(os.environ, env, clear=False):
            client = TestClient(app)
            status = client.get("/api/canva/status", headers=headers)
            self.assertEqual(status.status_code, 200)
            self.assertFalse(status.json()["configured"])
            self.assertIn("CANVA_REDIRECT_URI", status.json()["missing"])
            self.assertIn("live URL", status.json()["message"])

            start_post = client.post(
                "/api/canva/oauth/start",
                json={"return_to": "/projects"},
                headers=headers,
            )
            self.assertEqual(start_post.status_code, 503)
            self.assertNotIn("127.0.0.1", start_post.text)

            start_get = client.get(
                "/api/canva/oauth/start?return_to=/projects",
                headers=headers,
            )
            self.assertEqual(start_get.status_code, 503)


if __name__ == "__main__":
    unittest.main()
