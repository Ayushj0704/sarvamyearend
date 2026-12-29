"""Tests for Treg posters, AI status, workspace sync and beta video."""

from __future__ import annotations

import base64
import json
import os
import tempfile
import unittest
import wave
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import httpx
from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.main import app
from backend.schemas import AiPosterRequest, AiPosterResponse
from backend.services import ai_poster, db, supabase_storage
from backend.services.ai_poster import (
    build_poster_prompt,
    generate_ai_poster,
    resolve_route,
)
from backend.services.supabase_storage import StorageError, StoredMedia
from backend.services.treg import (
    TregClient,
    TregConfig,
    TregError,
    TregImageResult,
)
from backend.services.video_ad import create_beta_video
from backend.services.workspace_auth import (
    decode_workspace_cookie,
    encode_workspace_cookie,
)

try:
    from backend.tests.test_video_ad import make_png
except Exception:  # pragma: no cover
    make_png = None


PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n"
    + b"fake-png-payload-" * 24
)


def make_wav(seconds: float = 1.0) -> bytes:
    with tempfile.TemporaryDirectory() as temp_dir:
        path = Path(temp_dir) / "tone.wav"
        with wave.open(str(path), "wb") as wav_file:
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(8000)
            wav_file.writeframes(b"\x00\x00" * int(8000 * seconds))
        return path.read_bytes()


class TregClientTests(unittest.TestCase):
    def test_generate_image_sends_cost_capped_request_and_polls_task(self):
        seen = []
        encoded = base64.b64encode(PNG_BYTES).decode("ascii")

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            if request.method == "POST":
                self.assertEqual(
                    str(request.url),
                    "https://treg.test/call/reapi.image-gen.gemini-3-pro-image",
                )
                self.assertEqual(request.headers["x-treg-token"], "test-token")
                self.assertEqual(request.headers["x-treg-route-max-cost"], "0.05")
                self.assertIn("feature=ai-poster", request.headers["x-treg-meta"])
                self.assertTrue(request.headers.get("idempotency-key", "").startswith("poster-"))
                body = json.loads(request.content)
                self.assertEqual(
                    body,
                    {
                        "model": "gemini-3-pro-image-preview",
                        "prompt": "A polished poster",
                        "size": "1:1",
                        "resolution": "1K",
                    },
                )
                return httpx.Response(
                    200,
                    json={"id": "task_abc", "status": "processing"},
                    headers={
                        "x-treg-call-id": "call_123",
                        "x-treg-cost-micro": "30000",
                    },
                )
            self.assertEqual(
                str(request.url).split("?")[0],
                "https://treg.test/call/reapi.tasks.get",
            )
            self.assertEqual(request.url.params.get("id"), "task_abc")
            self.assertEqual(request.headers["x-treg-route-max-cost"], "0")
            self.assertNotIn("idempotency-key", request.headers)
            return httpx.Response(
                200,
                json={
                    "id": "task_abc",
                    "status": "completed",
                    "output": {"image_url": f"data:image/png;base64,{encoded}"},
                },
                headers={"x-treg-call-id": "call_123"},
            )

        client = TregClient(
            TregConfig(
                token="test-token",
                api_base="https://treg.test",
                max_cost_usd="0.05",
            ),
            transport=httpx.MockTransport(handler),
            sleep=lambda _: None,
        )
        result = client.generate_image(
            "A polished poster",
            idempotency_key="poster-click-123456",
        )
        self.assertEqual(result.image_bytes, PNG_BYTES)
        self.assertEqual(result.mime_type, "image/png")
        self.assertEqual(result.route, "reapi.image-gen.gemini-3-pro-image")
        self.assertEqual(result.call_id, "call_123")
        self.assertEqual(result.cost_micro, 30000)
        self.assertEqual(len(seen), 2)

    def test_generate_image_uses_route_specific_cost_caps(self):
        seen = []
        encoded = base64.b64encode(PNG_BYTES).decode("ascii")

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(
                (
                    str(request.url),
                    request.headers["x-treg-route-max-cost"],
                )
            )
            return httpx.Response(
                200,
                json={
                    "status": "completed",
                    "output": {
                        "image_url": f"data:image/png;base64,{encoded}"
                    },
                },
            )

        client = TregClient(
            TregConfig(
                token="test-token",
                api_base="https://treg.test",
                max_cost_usd="0.05",
                retry_max_cost_usd="0.15",
                retry_alt_max_cost_usd="0.05",
            ),
            transport=httpx.MockTransport(handler),
            sleep=lambda _: None,
        )
        retry = client.generate_image(
            "A poster",
            route="replicate.image-gen.nano-banana-2-1",
            idempotency_key="poster-retry-123456",
        )
        alt = client.generate_image(
            "A poster",
            route="replicate.image-gen.flux-schnell",
            idempotency_key="poster-alt-123456",
        )
        self.assertEqual(retry.route, "replicate.image-gen.nano-banana-2-1")
        self.assertEqual(alt.route, "replicate.image-gen.flux-schnell")
        self.assertEqual(
            [cap for _, cap in seen],
            ["0.15", "0.05"],
        )
        self.assertIn("nano-banana-2-1", seen[0][0])
        self.assertIn("flux-schnell", seen[1][0])

    def test_generate_image_sends_logo_as_reference_image_url_for_reapi(self):
        seen_bodies = []
        encoded = base64.b64encode(PNG_BYTES).decode("ascii")

        def handler(request: httpx.Request) -> httpx.Response:
            seen_bodies.append(json.loads(request.content))
            return httpx.Response(
                200,
                json={
                    "status": "completed",
                    "output": {
                        "image_url": f"data:image/png;base64,{encoded}"
                    },
                },
            )

        client = TregClient(
            TregConfig(token="test-token", api_base="https://treg.test"),
            transport=httpx.MockTransport(handler),
        )
        client.generate_image(
            "A poster with a logo",
            idempotency_key="poster-logo-123456",
            reference_image_url="https://storage.example/signed-logo.png?sig=1",
        )
        self.assertEqual(
            seen_bodies[0].get("image_urls"),
            ["https://storage.example/signed-logo.png?sig=1"],
        )

    def test_generate_image_does_not_retry_failed_requests(self):
        seen = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            return httpx.Response(
                502,
                json={"error": {"message": "Upstream failed", "code": "bad_gateway"}},
                headers={"x-treg-call-id": "call_fail", "x-treg-cost-micro": "0"},
            )

        client = TregClient(
            TregConfig(token="test-token", api_base="https://treg.test"),
            transport=httpx.MockTransport(handler),
        )
        with self.assertRaises(TregError) as caught:
            client.generate_image("poster", idempotency_key="click-key-123456")
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("Upstream failed", caught.exception.message)
        self.assertEqual(caught.exception.call_id, "call_fail")
        self.assertEqual(len(seen), 1)

    def test_generate_image_rejects_private_download_urls(self):
        seen = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            return httpx.Response(
                200,
                json={
                    "id": "task_private",
                    "status": "completed",
                    "output": {"image_url": "http://127.0.0.1/secret.png"},
                },
            )

        client = TregClient(
            TregConfig(token="test-token", api_base="https://treg.test"),
            transport=httpx.MockTransport(handler),
        )
        with self.assertRaises(TregError) as caught:
            client.generate_image("poster", idempotency_key="click-key-123456")
        self.assertIn("private image URL", caught.exception.message)
        self.assertEqual(len(seen), 1)

    def test_unconfigured_client_fails_before_network(self):
        client = TregClient(TregConfig(token="", api_base="https://treg.test"))
        with self.assertRaises(TregError) as caught:
            client.generate_image("poster", idempotency_key="click-key-123456")
        self.assertEqual(caught.exception.status_code, 503)

    def test_extract_context_posts_url_and_parses_fields(self):
        seen = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            self.assertEqual(
                str(request.url), "https://treg.test/call/treg.web.extract"
            )
            self.assertEqual(request.headers["x-treg-route-max-cost"], "0.01")
            self.assertEqual(json.loads(request.content), {"url": "https://shop.example/p"})
            return httpx.Response(
                200,
                json={
                    "title": "  Meera Candles  ",
                    "description": "Handmade soy candles",
                    "content": "Jasmine and sandalwood candles in glass jars.",
                },
                headers={"x-treg-call-id": "ctx_1", "x-treg-cost-micro": "1200"},
            )

        client = TregClient(
            TregConfig(token="test-token", api_base="https://treg.test"),
            transport=httpx.MockTransport(handler),
        )
        result = client.extract_context("https://shop.example/p")
        self.assertEqual(result["title"], "Meera Candles")
        self.assertEqual(result["description"], "Handmade soy candles")
        self.assertIn("Jasmine and sandalwood", result["text"])
        self.assertEqual(result["call_id"], "ctx_1")
        self.assertEqual(result["cost_micro"], 1200)
        self.assertEqual(len(seen), 1)


class AiPosterServiceTests(unittest.TestCase):
    def _payload(self, **overrides) -> AiPosterRequest:
        base = {
            "business_name": "Meera Candles",
            "products": "Handmade soy candles",
            "prices": "Gift set Rs 799",
            "tone": "friendly",
            "language": "mai",
            "occasion": "Diwali gifting",
            "headline": "Light up every home",
            "subheadline": "Handmade soy candles in glass jars",
            "cta": "Order the gift set",
            "palette": "amber",
            "poster_layout": "frame",
            "product_link": "https://shop.example/candles",
            "product_insights": "Jasmine and sandalwood soy wax.",
            "social_context": "Customers ask for gift wrapping.",
            "project_id": "prj_1",
            "ad_id": "ad_1",
        }
        base.update(overrides)
        return AiPosterRequest(**base)

    def test_prompt_preserves_language_exact_copy_and_grounded_facts(self):
        for language, expected in (
            ("en", "English"),
            ("hi", "Hindi (Devanagari script)"),
            ("mai", "Maithili (Devanagari script)"),
        ):
            prompt = build_poster_prompt(self._payload(language=language))
            self.assertIn(f"Language for every visible word: {expected}", prompt)
            self.assertIn('Headline: "Light up every home"', prompt)
            self.assertIn('Supporting line: "Handmade soy candles in glass jars"', prompt)
            self.assertIn('Call to action: "Order the gift set"', prompt)
            self.assertIn('Business name: "Meera Candles"', prompt)
            self.assertIn("Jasmine and sandalwood soy wax.", prompt)
            self.assertIn("Customers ask for gift wrapping.", prompt)
            self.assertIn("never invent offers, prices, awards or claims", prompt)
            self.assertIn("No extra slogans", prompt)

    def test_resolve_route_only_allows_configured_routes(self):
        with patch.object(
            ai_poster,
            "configured_image_routes",
            return_value=("primary.route", "retry.route", "alt.route"),
        ):
            self.assertEqual(resolve_route(""), "primary.route")
            self.assertEqual(resolve_route("retry.route"), "retry.route")
            self.assertEqual(resolve_route("alt.route"), "alt.route")
            with self.assertRaises(HTTPException) as caught:
                resolve_route("other.provider.route")
            self.assertEqual(caught.exception.status_code, 400)
            with self.assertRaises(HTTPException):
                resolve_route("retry.route", allow_retry=False)

    def test_generate_poster_uploads_private_media_and_returns_inline_image(self):
        fake = MagicMock()
        fake.generate_image.return_value = TregImageResult(
            image_bytes=PNG_BYTES,
            mime_type="image/png",
            route="reapi.image-gen.gemini-3-pro-image",
            call_id="call_poster",
            cost_micro=30000,
        )
        stored = StoredMedia(
            path="ai-posters/test.png",
            bucket="autoad-media",
            mime_type="image/png",
            size_bytes=len(PNG_BYTES),
        )
        with patch.object(
            ai_poster,
            "configured_image_routes",
            return_value=(
                "reapi.image-gen.gemini-3-pro-image",
                "replicate.image-gen.nano-banana-2-1",
                "replicate.image-gen.flux-schnell",
            ),
        ), patch.object(ai_poster, "storage_configured", return_value=True), patch.object(
            ai_poster, "upload_media", return_value=stored
        ) as upload:
            response = generate_ai_poster(self._payload(), client=fake)
        self.assertTrue(response.ok)
        self.assertEqual(response.status, "completed")
        self.assertEqual(response.route, "reapi.image-gen.gemini-3-pro-image")
        self.assertEqual(response.call_id, "call_poster")
        self.assertEqual(response.cost_micro, 30000)
        self.assertEqual(response.storage, "supabase")
        self.assertEqual(response.media_path, "ai-posters/test.png")
        self.assertEqual(
            base64.b64decode(response.image_base64),
            PNG_BYTES,
        )
        self.assertIn("AI poster generated.", response.message)
        fake.generate_image.assert_called_once()
        kwargs = fake.generate_image.call_args.kwargs
        self.assertEqual(kwargs["route"], "reapi.image-gen.gemini-3-pro-image")
        self.assertEqual(kwargs["size"], "1:1")
        self.assertEqual(kwargs["resolution"], "1K")
        upload.assert_called_once()
        self.assertEqual(upload.call_args.kwargs["mime_type"], "image/png")

    def test_prompt_adds_logo_reference_rules_when_logo_is_attached(self):
        logo_data_url = (
            "data:image/png;base64," + base64.b64encode(PNG_BYTES).decode("ascii")
        )
        prompt = build_poster_prompt(self._payload(logo_data_url=logo_data_url))
        self.assertIn("Image 1 is the business's actual supplied brand logo.", prompt)
        self.assertIn("Reproduce that logo faithfully", prompt)
        self.assertIn("do not repeat the business name again", prompt)

        without_reference = build_poster_prompt(
            self._payload(logo_data_url=logo_data_url),
            include_logo_reference=False,
        )
        self.assertNotIn("Brand logo reference:", without_reference)

    def test_generate_poster_uploads_temp_logo_reference_and_cleans_it_up(self):
        logo_data_url = (
            "data:image/png;base64," + base64.b64encode(PNG_BYTES).decode("ascii")
        )
        fake = MagicMock()
        fake.generate_image.return_value = TregImageResult(
            image_bytes=PNG_BYTES,
            mime_type="image/png",
            route="reapi.image-gen.gemini-3-pro-image",
            call_id="call_logo_poster",
            cost_micro=30000,
        )
        logo_stored = StoredMedia(
            path="brand-logos/temp-logo.png",
            bucket="autoad-media",
            mime_type="image/png",
            size_bytes=len(PNG_BYTES),
            signed_url="https://storage.example/signed-logo.png?sig=1",
        )
        poster_stored = StoredMedia(
            path="ai-posters/test.png",
            bucket="autoad-media",
            mime_type="image/png",
            size_bytes=len(PNG_BYTES),
        )
        with patch.object(
            ai_poster,
            "configured_image_routes",
            return_value=(
                "reapi.image-gen.gemini-3-pro-image",
                "replicate.image-gen.nano-banana-2-1",
                "replicate.image-gen.flux-schnell",
            ),
        ), patch.object(ai_poster, "storage_configured", return_value=True), patch.object(
            ai_poster,
            "upload_media",
            side_effect=[logo_stored, poster_stored],
        ) as upload, patch.object(ai_poster, "delete_media") as delete:
            response = generate_ai_poster(
                self._payload(logo_data_url=logo_data_url), client=fake
            )
        self.assertTrue(response.ok)
        self.assertEqual(
            fake.generate_image.call_args.kwargs["reference_image_url"],
            "https://storage.example/signed-logo.png?sig=1",
        )
        self.assertIn("Image 1 is the business's actual supplied brand logo.", response.prompt)
        self.assertEqual(upload.call_count, 2)
        first_upload = upload.call_args_list[0]
        self.assertTrue(first_upload.kwargs["with_signed_url"])
        self.assertTrue(first_upload.kwargs["path"].startswith("brand-logos/temp-"))
        self.assertTrue(first_upload.kwargs["path"].endswith(".png"))
        delete.assert_called_once_with("brand-logos/temp-logo.png")
        self.assertEqual(response.media_path, "ai-posters/test.png")

    def test_generate_poster_skips_logo_reference_for_flux_and_notes_it(self):
        logo_data_url = (
            "data:image/png;base64," + base64.b64encode(PNG_BYTES).decode("ascii")
        )
        fake = MagicMock()
        fake.generate_image.return_value = TregImageResult(
            image_bytes=PNG_BYTES,
            route="replicate.image-gen.flux-schnell",
            call_id="call_flux",
            cost_micro=5000,
        )
        with patch.object(
            ai_poster,
            "configured_image_routes",
            return_value=(
                "reapi.image-gen.gemini-3-pro-image",
                "replicate.image-gen.nano-banana-2-1",
                "replicate.image-gen.flux-schnell",
            ),
        ), patch.object(ai_poster, "storage_configured", return_value=False), patch.object(
            ai_poster, "upload_media"
        ) as upload:
            response = generate_ai_poster(
                self._payload(
                    route="replicate.image-gen.flux-schnell",
                    logo_data_url=logo_data_url,
                ),
                client=fake,
            )
        self.assertEqual(fake.generate_image.call_args.kwargs["reference_image_url"], "")
        self.assertIn("FLUX Schnell does not accept a logo reference", response.message)
        self.assertNotIn("Brand logo reference:", response.prompt)
        upload.assert_not_called()

    def test_generate_poster_rejects_invalid_logo_before_calling_treg(self):
        fake = MagicMock()
        with patch.object(
            ai_poster,
            "configured_image_routes",
            return_value=("primary.route", "retry.route", "alt.route"),
        ):
            with self.assertRaises(HTTPException) as caught:
                generate_ai_poster(
                    self._payload(logo_data_url="data:image/png;base64,aGk="),
                    client=fake,
                )
        self.assertEqual(caught.exception.status_code, 400)
        self.assertIn("PNG, JPG or WebP", caught.exception.detail)
        fake.generate_image.assert_not_called()

    def test_generate_poster_keeps_inline_when_private_storage_fails(self):
        fake = MagicMock()
        fake.generate_image.return_value = TregImageResult(
            image_bytes=PNG_BYTES,
            route="replicate.image-gen.flux-schnell",
            call_id="call_alt",
            cost_micro=5000,
        )
        with patch.object(
            ai_poster,
            "configured_image_routes",
            return_value=("primary.route", "retry.route", "alt.route"),
        ), patch.object(ai_poster, "storage_configured", return_value=True), patch.object(
            ai_poster,
            "upload_media",
            side_effect=StorageError("offline", 502),
        ):
            response = generate_ai_poster(
                self._payload(route="alt.route"), client=fake
            )
        self.assertEqual(response.storage, "inline")
        self.assertEqual(response.media_path, "")
        self.assertIn("kept inline", response.message)
        self.assertEqual(response.route, "replicate.image-gen.flux-schnell")

    def test_generate_poster_maps_treg_errors_without_retry(self):
        fake = MagicMock()
        fake.generate_image.side_effect = TregError(
            "Treg rate limit reached. Wait a moment, then retry.",
            status_code=429,
        )
        with patch.object(
            ai_poster,
            "configured_image_routes",
            return_value=("primary.route", "retry.route", "alt.route"),
        ):
            with self.assertRaises(HTTPException) as caught:
                generate_ai_poster(self._payload(), client=fake)
        self.assertEqual(caught.exception.status_code, 429)
        self.assertIn("rate limit", caught.exception.detail)
        self.assertEqual(fake.generate_image.call_count, 1)


class StudioApiTests(unittest.TestCase):
    def test_ai_status_reports_routes_without_exposing_secrets(self):
        with patch("backend.api.studio.get_treg_token", return_value="secret-token"), patch(
            "backend.api.studio.active_image_provider", return_value="treg"
        ), patch(
            "backend.api.studio.storage_configured", return_value=True
        ), patch(
            "backend.api.studio.db.database_configured", return_value=True
        ), patch(
            "backend.api.studio.configured_route_max_costs",
            return_value=("0.05", "0.15", "0.05"),
        ):
            response = TestClient(app).get("/api/ai/status")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["treg_configured"])
        self.assertTrue(data["image_configured"])
        self.assertEqual(data["image_provider"], "treg")
        self.assertTrue(data["supabase_configured"])
        self.assertTrue(data["database_configured"])
        self.assertEqual(data["media_bucket"], "autoad-media")
        self.assertNotIn("secret-token", response.text)
        self.assertTrue(data["image_model"])
        self.assertTrue(data["image_retry_model"])
        self.assertEqual(data["image_max_cost_usd"], "0.05")
        self.assertEqual(data["image_retry_max_cost_usd"], "0.15")
        self.assertEqual(data["image_retry_alt_max_cost_usd"], "0.05")

    def test_cloudflare_ai_client_and_poster_orchestration(self):
        from backend.services.cloudflare_ai import (
            CloudflareAIClient,
            CloudflareAIConfig,
            CloudflareAIError,
            CloudflareImageResult,
        )

        jpeg_bytes = b"\xff\xd8\xff\xe0" + b"fake-jpeg" * 16
        encoded = base64.b64encode(jpeg_bytes).decode("ascii")
        seen = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            self.assertEqual(
                str(request.url),
                "https://api.cloudflare.com/client/v4/accounts/acc-123/ai/run/@cf/black-forest-labs/flux-1-schnell",
            )
            self.assertEqual(request.headers["authorization"], "Bearer cf-tok")
            body = json.loads(request.content)
            self.assertLessEqual(len(body["prompt"]), 2048)
            self.assertEqual(body["steps"], 6)
            return httpx.Response(
                200,
                json={"success": True, "result": {"image": encoded}},
                headers={"cf-ray": "ray-xyz"},
            )

        cf_client = CloudflareAIClient(
            CloudflareAIConfig(
                account_id="acc-123",
                api_token="cf-tok",
                model="@cf/black-forest-labs/flux-1-schnell",
                steps=6,
            ),
            transport=httpx.MockTransport(handler),
        )
        result = cf_client.generate_image("A" * 3000)
        self.assertEqual(result.image_bytes, jpeg_bytes)
        self.assertEqual(result.mime_type, "image/jpeg")
        self.assertEqual(result.call_id, "ray-xyz")
        self.assertEqual(len(seen), 1)

        unconfigured = CloudflareAIClient(CloudflareAIConfig())
        with self.assertRaises(CloudflareAIError) as caught:
            unconfigured.generate_image("test")
        self.assertEqual(caught.exception.status_code, 503)

        fake_cf = MagicMock()
        fake_cf.generate_image.return_value = CloudflareImageResult(
            image_bytes=jpeg_bytes,
            mime_type="image/jpeg",
            route="@cf/black-forest-labs/flux-1-schnell",
            call_id="ray-1",
        )
        payload = AiPosterRequest(
            business_name="Meera Candles",
            headline="Glow this Diwali",
            language="en",
        )
        with patch.object(ai_poster, "storage_configured", return_value=False):
            poster = generate_ai_poster(payload, cloudflare_client=fake_cf)
        self.assertTrue(poster.ok)
        self.assertEqual(poster.mime_type, "image/jpeg")
        self.assertEqual(poster.storage, "inline")
        self.assertEqual(base64.b64decode(poster.image_base64), jpeg_bytes)
        fake_cf.generate_image.assert_called_once()

    def test_ai_poster_route_records_treg_call_and_returns_image(self):
        result = AiPosterResponse(
            ok=True,
            status="completed",
            image_base64=base64.b64encode(PNG_BYTES).decode("ascii"),
            mime_type="image/png",
            prompt="prompt",
            route="reapi.image-gen.gemini-3-pro-image",
            call_id="call_1",
            cost_micro=30000,
            media_path="ai-posters/x.png",
            storage="supabase",
            message="AI poster generated with Treg.",
        )
        logo_data_url = (
            "data:image/png;base64," + base64.b64encode(PNG_BYTES).decode("ascii")
        )
        with patch(
            "backend.api.studio.generate_ai_poster", return_value=result
        ) as poster_mock, patch(
            "backend.api.studio.db.record_media_asset"
        ) as media_mock, patch(
            "backend.api.studio.db.record_treg_call"
        ) as treg_mock:
            response = TestClient(app).post(
                "/api/ai-poster",
                json={
                    "business_name": "Meera Candles",
                    "headline": "Light up every home",
                    "language": "hi",
                    "logo_data_url": logo_data_url,
                },
            )
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertTrue(data["ok"])
        self.assertEqual(data["route"], "reapi.image-gen.gemini-3-pro-image")
        self.assertIn("autoad_workspace", response.headers.get("set-cookie", ""))
        self.assertEqual(poster_mock.call_args.args[0].logo_data_url, logo_data_url)
        media_mock.assert_called_once()
        treg_mock.assert_called_once()
        self.assertEqual(treg_mock.call_args.kwargs["feature"], "ai-poster")

    def test_beta_video_route_returns_mp4_and_validates_upload(self):
        with patch(
            "backend.api.studio.create_beta_video", return_value=b"fake-mp4-bytes"
        ) as create_mock:
            response = TestClient(app).post(
                "/api/beta-video",
                files={"frame": ("poster.png", PNG_BYTES, "image/png")},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.content, b"fake-mp4-bytes")
        self.assertEqual(response.headers["content-type"], "video/mp4")
        self.assertIn("autoad-beta-video.mp4", response.headers["content-disposition"])
        self.assertNotIn("audio", create_mock.call_args.kwargs)
        self.assertIn("no-store", response.headers.get("cache-control", ""))

        wrong = TestClient(app).post(
            "/api/beta-video",
            files={"frame": ("poster.gif", b"GIF89a", "image/gif")},
        )
        self.assertEqual(wrong.status_code, 400)
        missing = TestClient(app).post("/api/beta-video")
        self.assertEqual(missing.status_code, 422)


class BetaVideoServiceTests(unittest.TestCase):
    @patch("backend.services.video_ad.subprocess.run")
    def test_one_frame_uses_blurred_vertical_poster_and_slow_push(self, run_mock):
        seen = []

        def fake_run(command, **kwargs):
            seen.append(command)
            Path(command[-1]).write_bytes(b"fake-mp4-bytes")
            return SimpleNamespace(returncode=0, stdout="", stderr=b"")

        run_mock.side_effect = fake_run
        result = create_beta_video(
            frame_bytes=PNG_BYTES,
            frame_content_type="image/png",
        )
        self.assertEqual(result, b"fake-mp4-bytes")
        self.assertEqual(len(seen), 1)
        command = seen[0]
        filter_value = command[command.index("-filter_complex") + 1]
        self.assertIn("gblur=sigma=26", filter_value)
        self.assertIn("zoompan", filter_value)
        self.assertNotIn("xfade", filter_value)
        self.assertNotIn("aac", command)
        self.assertIn("8.00", command)

    @patch("backend.services.video_ad.subprocess.run")
    def test_two_frames_and_audio_crossfade_and_mux_aac(self, run_mock):
        calls = []

        def fake_run(command, **kwargs):
            calls.append(command)
            if command[0] == "ffprobe":
                return SimpleNamespace(returncode=0, stdout="6.0\n", stderr="")
            Path(command[-1]).write_bytes(b"fake-mp4-bytes")
            return SimpleNamespace(returncode=0, stdout="", stderr=b"")

        run_mock.side_effect = fake_run
        result = create_beta_video(
            frame_bytes=PNG_BYTES,
            frame_content_type="image/png",
            second_frame_bytes=PNG_BYTES,
            second_frame_content_type="image/png",
            audio_bytes=make_wav(1),
            audio_content_type="audio/wav",
        )
        self.assertEqual(result, b"fake-mp4-bytes")
        self.assertEqual(len(calls), 2)
        ffmpeg_command = calls[1]
        filter_value = ffmpeg_command[ffmpeg_command.index("-filter_complex") + 1]
        self.assertIn("xfade=transition=fade", filter_value)
        self.assertIn("2:a:0", ffmpeg_command)
        self.assertIn("aac", ffmpeg_command)
        self.assertIn("6.00", ffmpeg_command)

    def test_rejects_wrong_type_and_missing_frames_before_ffmpeg(self):
        with self.assertRaises(HTTPException) as caught:
            create_beta_video(frame_bytes=PNG_BYTES, frame_content_type="image/gif")
        self.assertEqual(caught.exception.status_code, 400)
        self.assertIn("PNG, JPG or WebP", caught.exception.detail)

        with self.assertRaises(HTTPException) as caught:
            create_beta_video(frame_bytes=b"", frame_content_type="image/png")
        self.assertEqual(caught.exception.status_code, 400)


class WorkspaceAndStorageTests(unittest.TestCase):
    def test_workspace_cookie_round_trip_and_tamper_rejection(self):
        workspace_id = "11111111-1111-4111-8111-111111111111"
        encoded = encode_workspace_cookie(workspace_id)
        self.assertEqual(decode_workspace_cookie(encoded), workspace_id)
        self.assertIsNone(decode_workspace_cookie(encoded + "x"))
        self.assertIsNone(decode_workspace_cookie("not-a-cookie"))

    def test_workspace_get_and_put_use_signed_cookie_and_safe_fallback(self):
        with patch("backend.api.workspace.db.database_configured", return_value=False):
            client = TestClient(app)
            response = client.get("/api/workspace")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertFalse(data["persisted"])
        self.assertEqual(data["store"], {})
        self.assertIn("Local work stays on this device", data["message"])
        self.assertIn("autoad_workspace", response.headers.get("set-cookie", ""))

        saved_store = {"schemaVersion": 1, "projects": []}
        with patch("backend.api.workspace.db.database_configured", return_value=True), patch(
            "backend.api.workspace.db.save_workspace_store", return_value=True
        ) as save_mock:
            put_response = TestClient(app).put(
                "/api/workspace", json={"store": saved_store}
            )
        self.assertEqual(put_response.status_code, 200)
        self.assertTrue(put_response.json()["persisted"])
        save_mock.assert_called_once()

    def test_private_storage_upload_rejects_unsafe_paths_and_uses_server_key(self):
        with self.assertRaises(StorageError):
            supabase_storage.upload_media(
                PNG_BYTES,
                path="../escape.png",
                mime_type="image/png",
            )

        with patch.object(
            supabase_storage,
            "_config",
            return_value=("https://project.supabase.co", "server-secret", "autoad-media"),
        ):
            fake_client = MagicMock()
            fake_client.__enter__.return_value = fake_client
            fake_client.post.return_value = SimpleNamespace(status_code=200)
            with patch.object(
                supabase_storage.httpx, "Client", return_value=fake_client
            ):
                stored = supabase_storage.upload_media(
                    PNG_BYTES,
                    path="ai-posters/test.png",
                    mime_type="image/png",
                )
        self.assertEqual(stored.path, "ai-posters/test.png")
        self.assertEqual(stored.bucket, "autoad-media")
        self.assertEqual(stored.size_bytes, len(PNG_BYTES))
        post_args = fake_client.post.call_args
        self.assertIn("/storage/v1/object/autoad-media/ai-posters/test.png", post_args.args[0])
        headers = post_args.kwargs["headers"]
        self.assertEqual(headers["Authorization"], "Bearer server-secret")
        self.assertEqual(headers["Content-Type"], "image/png")


if __name__ == "__main__":
    unittest.main()
