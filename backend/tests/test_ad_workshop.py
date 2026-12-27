"""Tests for project-aware ideas and ad content generation."""

from __future__ import annotations

import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sarvamai.core.api_error import ApiError

from backend.main import app
from backend.schemas import (
    AdIdea,
    AdRevisionRequest,
    ContentRequest,
    GeneratedAdContent,
    IdeasRequest,
    IdeasResponse,
)
from backend.services.ad_workshop import (
    generate_ad_content,
    generate_campaign_ideas,
    revise_ad_content,
)

PROFILE = {
    "business_name": "Meera Candles",
    "products": "Handmade soy candles and gift sets",
    "prices": "Gift set ₹499",
    "tone": "friendly",
    "language": "en",
}

RECENT_AD = {
    "occasion": "Diwali",
    "idea": {"title": "Festive glow", "reason": "Candles suit Diwali gifting."},
    "content": {
        "instagram_caption": "Light up Diwali with handmade soy candles.",
        "whatsapp_message": "Looking for a Diwali gift? Our candle sets are ready.",
        "video_script": "1. Show the gift set.\n2. Light a candle.",
        "voiceover_script": "Light up Diwali with handmade soy candles.",
    },
    "language": "en",
}

STYLE_AD = {
    "occasion": "New Year",
    "idea": {"title": "A brighter start", "reason": "New Year is a gifting moment."},
    "content": {
        "instagram_caption": "Start the new year with a warm glow.",
        "whatsapp_message": "Planning a New Year gift? Our candle sets are ready.",
        "video_script": "1. Show the candle set.\n2. Light a candle.",
        "voiceover_script": "Start the new year with a warm glow.",
    },
    "language": "en",
}


def fake_response(content: str, finish_reason: str = "stop"):
    message = SimpleNamespace(content=content, reasoning_content=None)
    choice = SimpleNamespace(
        message=message,
        finish_reason=finish_reason,
        index=0,
    )
    return SimpleNamespace(choices=[choice])


def fake_client(content: str, finish_reason: str = "stop"):
    client = Mock()
    client.chat.completions_v2 = Mock(
        return_value=fake_response(content, finish_reason)
    )
    return client


class IdeaGenerationTests(unittest.TestCase):
    def setUp(self):
        self.request = IdeasRequest(
            occasion="New Year gifting",
            profile=PROFILE,
            recent_ads=[RECENT_AD],
        )

    @patch("backend.services.ad_workshop.get_client")
    def test_calls_sarvam_once_with_strict_schema_and_project_context(
        self, get_client
    ):
        client = fake_client(
            json.dumps(
                {
                    "different_project": False,
                    "ideas": [
                        {"title": "A brighter start", "reason": "Fits New Year gifting."},
                        {"title": "Gift set moment", "reason": "Uses the saved product."},
                        {"title": "Unbox the glow", "reason": "Shows the candles in use."},
                    ],
                }
            )
        )
        get_client.return_value = client

        result = generate_campaign_ideas(self.request)

        self.assertFalse(result.different_project)
        self.assertEqual(len(result.ideas), 3)
        self.assertEqual(result.ideas[0].title, "A brighter start")
        client.chat.completions_v2.assert_called_once()
        kwargs = client.chat.completions_v2.call_args.kwargs
        self.assertEqual(kwargs["model"], "sarvam-105b")
        self.assertEqual(kwargs["reasoning_effort"], "none")
        self.assertEqual(kwargs["temperature"], 0.6)
        self.assertEqual(kwargs["request_options"]["max_retries"], 0)
        self.assertEqual(kwargs["response_format"]["type"], "json_schema")
        self.assertTrue(kwargs["response_format"]["json_schema"]["strict"])
        self.assertEqual(
            kwargs["response_format"]["json_schema"]["name"], "campaign_ideas"
        )

        system_prompt = kwargs["messages"][0]["content"]
        user_message = kwargs["messages"][1]["content"]
        self.assertIn("Meera Candles", user_message)
        self.assertIn("OWNER REQUEST (controlling brief", user_message)
        self.assertIn('"owner_request"', user_message)
        self.assertIn('"saved_profile"', user_message)
        self.assertIn('"recent_ads_style_only"', user_message)
        self.assertNotIn('"project_profile"', user_message)
        self.assertIn("New Year gifting", user_message)
        self.assertIn("Festive glow", user_message)
        self.assertIn("English", system_prompt)
        self.assertIn("different_project = true", system_prompt)
        self.assertIn("saved_profile.business_name", system_prompt)
        self.assertIn("Never blend a different business", system_prompt)
        schema = kwargs["response_format"]["json_schema"]["schema"]
        self.assertIn("different_project", schema["required"])
        self.assertIn("ideas", schema["required"])
        self.assertNotIn("prj_", user_message)
        self.assertNotIn("createdAt", user_message)
        self.assertNotIn("updatedAt", user_message)

    @patch("backend.services.ad_workshop.get_client")
    def test_returns_different_project_without_ideas_for_another_business(
        self, get_client
    ):
        request = IdeasRequest(
            occasion=(
                "I have recently started an AI content creation business and "
                "I am not figuring out what should I post to get more "
                "engagement on social media."
            ),
            profile=PROFILE,
            recent_ads=[RECENT_AD],
        )
        client = fake_client(
            json.dumps({"different_project": True, "ideas": []})
        )
        get_client.return_value = client

        result = generate_campaign_ideas(request)

        self.assertTrue(result.different_project)
        self.assertEqual(result.ideas, [])
        client.chat.completions_v2.assert_called_once()
        kwargs = client.chat.completions_v2.call_args.kwargs
        self.assertIn(
            "AI content creation business",
            kwargs["messages"][1]["content"],
        )

    @patch("backend.services.ad_workshop.get_client")
    def test_accepts_between_three_and_five_ideas(self, get_client):
        for count in (3, 4, 5):
            get_client.return_value = fake_client(
                json.dumps(
                    {
                        "ideas": [
                            {"title": f"Idea {index}", "reason": "A short reason."}
                            for index in range(count)
                        ]
                    }
                )
            )
            result = generate_campaign_ideas(self.request)
            self.assertEqual(len(result.ideas), count)

    @patch("backend.services.ad_workshop.get_client")
    def test_rejects_fewer_than_three_or_more_than_five_ideas(self, get_client):
        for count in (2, 6):
            get_client.return_value = fake_client(
                json.dumps(
                    {
                        "ideas": [
                            {"title": f"Idea {index}", "reason": "A reason."}
                            for index in range(count)
                        ]
                    }
                )
            )
            with self.assertRaises(HTTPException) as caught:
                generate_campaign_ideas(self.request)
            self.assertEqual(caught.exception.status_code, 502)
            self.assertIn("unexpected number of ideas", caught.exception.detail)

    @patch("backend.services.ad_workshop.get_client")
    def test_rejects_bad_json_and_placeholder_ideas(self, get_client):
        get_client.return_value = fake_client("not json")
        with self.assertRaises(HTTPException) as caught:
            generate_campaign_ideas(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("unexpected format", caught.exception.detail)

        three = [
            {"title": "One", "reason": "Reason one."},
            {"title": "Two", "reason": "Reason two."},
            {"title": "   ", "reason": "Reason three."},
        ]
        get_client.return_value = fake_client(json.dumps({"ideas": three}))
        with self.assertRaises(HTTPException) as caught:
            generate_campaign_ideas(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("incomplete ideas", caught.exception.detail)

    @patch("backend.services.ad_workshop.get_client")
    def test_maps_rate_limit_and_no_credit_errors(self, get_client):
        client = Mock()
        get_client.return_value = client

        client.chat.completions_v2 = Mock(
            side_effect=ApiError(status_code=429, body={"message": "rate limit"})
        )
        with self.assertRaises(HTTPException) as caught:
            generate_campaign_ideas(self.request)
        self.assertEqual(caught.exception.status_code, 429)
        self.assertIn("rate limit", caught.exception.detail.lower())

        client.chat.completions_v2 = Mock(
            side_effect=ApiError(status_code=402, body={"message": "credits"})
        )
        with self.assertRaises(HTTPException) as caught:
            generate_campaign_ideas(self.request)
        self.assertEqual(caught.exception.status_code, 402)
        self.assertIn("no credits", caught.exception.detail.lower())

    @patch("backend.services.ad_workshop.get_client")
    def test_reports_truncated_response(self, get_client):
        get_client.return_value = fake_client("", finish_reason="length")
        with self.assertRaises(HTTPException) as caught:
            generate_campaign_ideas(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("cut off", caught.exception.detail.lower())


class AdContentGenerationTests(unittest.TestCase):
    def setUp(self):
        self.request = ContentRequest(
            occasion="New Year gifting",
            profile={**PROFILE, "language": "hi"},
            recent_ads=[RECENT_AD],
            idea=AdIdea(
                title="A brighter start",
                reason="Fits New Year gifting.",
            ),
        )

    @patch("backend.services.ad_workshop.get_client")
    def test_generates_all_four_pieces_in_one_call(self, get_client):
        content = {
            "instagram_caption": "  नए साल की शुरुआत रोशनी से करें।  ",
            "whatsapp_message": "नए साल के लिए हैंडमेड सोया कैंडल गिफ्ट सेट देखें।",
            "video_script": "1. गिफ्ट सेट दिखाएँ।\n2. कैंडल जलाएँ।\n3. ब्रांड का नाम दिखाएँ।",
            "voiceover_script": "नए साल की शुरुआत रोशनी से करें। हैंडमेड सोया कैंडल गिफ्ट सेट आपके लिए है।",
        }
        client = fake_client(json.dumps(content, ensure_ascii=False))
        get_client.return_value = client

        result = generate_ad_content(self.request)

        self.assertEqual(
            result,
            GeneratedAdContent(
                instagram_caption=content["instagram_caption"].strip(),
                whatsapp_message=content["whatsapp_message"].strip(),
                video_script=content["video_script"].strip(),
                voiceover_script=content["voiceover_script"].strip(),
            ),
        )
        client.chat.completions_v2.assert_called_once()
        kwargs = client.chat.completions_v2.call_args.kwargs
        self.assertEqual(kwargs["model"], "sarvam-105b")
        self.assertEqual(kwargs["request_options"]["max_retries"], 0)
        self.assertEqual(
            kwargs["response_format"]["json_schema"]["name"], "ad_content"
        )
        self.assertIn("Hindi", kwargs["messages"][0]["content"])
        self.assertIn("CHOSEN IDEA", kwargs["messages"][1]["content"])
        self.assertIn("A brighter start", kwargs["messages"][1]["content"])
        self.assertIn("Meera Candles", kwargs["messages"][1]["content"])

    @patch("backend.services.ad_workshop.get_client")
    def test_rejects_missing_piece_placeholder_and_overlong_voiceover(
        self, get_client
    ):
        valid = {
            "instagram_caption": "Caption",
            "whatsapp_message": "Message",
            "video_script": "1. Scene\n2. Scene",
            "voiceover_script": "Spoken script.",
        }

        missing = dict(valid)
        missing.pop("video_script")
        get_client.return_value = fake_client(json.dumps(missing))
        with self.assertRaises(HTTPException) as caught:
            generate_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("unexpected format", caught.exception.detail)

        placeholder = {**valid, "instagram_caption": "TBD"}
        get_client.return_value = fake_client(json.dumps(placeholder))
        with self.assertRaises(HTTPException) as caught:
            generate_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("empty draft", caught.exception.detail)

        overlong = {**valid, "voiceover_script": "क" * 2501}
        get_client.return_value = fake_client(
            json.dumps(overlong, ensure_ascii=False)
        )
        with self.assertRaises(HTTPException) as caught:
            generate_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("too long", caught.exception.detail)


class AdRevisionTests(unittest.TestCase):
    def setUp(self):
        self.request = AdRevisionRequest(
            profile=PROFILE,
            current_ad=RECENT_AD,
            recent_ads=[STYLE_AD],
            change_request="Make the caption shorter and mention the gift set.",
        )

    @patch("backend.services.ad_workshop.get_client")
    def test_revises_all_four_pieces_in_one_call_with_current_ad_and_request(
        self, get_client
    ):
        revised = {
            "instagram_caption": "  Light up Diwali with our gift set.  ",
            "whatsapp_message": "Looking for a Diwali gift? Our candle gift set is ready.",
            "video_script": "1. Show the gift set.\n2. Light a candle.",
            "voiceover_script": "Light up Diwali with our handmade candle gift set.",
        }
        client = fake_client(json.dumps(revised))
        get_client.return_value = client

        result = revise_ad_content(self.request)

        self.assertEqual(
            result,
            GeneratedAdContent(
                instagram_caption=revised["instagram_caption"].strip(),
                whatsapp_message=revised["whatsapp_message"].strip(),
                video_script=revised["video_script"].strip(),
                voiceover_script=revised["voiceover_script"].strip(),
            ),
        )
        client.chat.completions_v2.assert_called_once()
        kwargs = client.chat.completions_v2.call_args.kwargs
        self.assertEqual(kwargs["model"], "sarvam-105b")
        self.assertEqual(kwargs["reasoning_effort"], "none")
        self.assertEqual(kwargs["temperature"], 0.6)
        self.assertEqual(kwargs["max_tokens"], 1800)
        self.assertEqual(kwargs["request_options"]["max_retries"], 0)
        self.assertTrue(kwargs["response_format"]["json_schema"]["strict"])
        self.assertEqual(
            kwargs["response_format"]["json_schema"]["name"],
            "revised_ad_content",
        )

        system_prompt = kwargs["messages"][0]["content"]
        user_message = kwargs["messages"][1]["content"]
        self.assertIn("English", system_prompt)
        self.assertIn("truth rules", system_prompt.lower())
        self.assertIn("change request", system_prompt.lower())
        self.assertIn("OWNER CHANGE REQUEST", user_message)
        self.assertIn(
            "Make the caption shorter and mention the gift set.",
            user_message,
        )
        self.assertIn("CURRENT AD TO REVISE", user_message)
        self.assertIn("Light up Diwali with handmade soy candles.", user_message)
        self.assertIn("Meera Candles", user_message)
        self.assertIn('"saved_profile"', user_message)
        self.assertIn('"current_ad"', user_message)
        self.assertIn('"recent_ads_style_only"', user_message)
        self.assertIn("Start the new year with a warm glow.", user_message)
        self.assertNotIn("prj_", user_message)
        self.assertNotIn("createdAt", user_message)
        self.assertNotIn("updatedAt", user_message)

    @patch("backend.services.ad_workshop.get_client")
    def test_uses_saved_ad_language_for_the_revision(self, get_client):
        request = AdRevisionRequest(
            profile=PROFILE,
            current_ad={**RECENT_AD, "language": "hi"},
            recent_ads=[],
            change_request="Make it shorter.",
        )
        client = fake_client(
            json.dumps(
                {
                    "instagram_caption": "कैप्शन",
                    "whatsapp_message": "संदेश",
                    "video_script": "1. दृश्य",
                    "voiceover_script": "आवाज़",
                },
                ensure_ascii=False,
            )
        )
        get_client.return_value = client

        revise_ad_content(request)

        system_prompt = client.chat.completions_v2.call_args.kwargs[
            "messages"
        ][0]["content"]
        self.assertIn("Hindi", system_prompt)
        self.assertIn("recent_ads_style_only", client.chat.completions_v2.call_args.kwargs["messages"][1]["content"])

    @patch("backend.services.ad_workshop.get_client")
    def test_rejects_bad_json_placeholder_and_overlong_voiceover(
        self, get_client
    ):
        valid = {
            "instagram_caption": "Caption",
            "whatsapp_message": "Message",
            "video_script": "1. Scene\n2. Scene",
            "voiceover_script": "Spoken script.",
        }

        get_client.return_value = fake_client("not json")
        with self.assertRaises(HTTPException) as caught:
            revise_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("unexpected format", caught.exception.detail)

        placeholder = {**valid, "whatsapp_message": "TBD"}
        get_client.return_value = fake_client(json.dumps(placeholder))
        with self.assertRaises(HTTPException) as caught:
            revise_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("empty revision", caught.exception.detail)

        overlong = {**valid, "voiceover_script": "क" * 2501}
        get_client.return_value = fake_client(
            json.dumps(overlong, ensure_ascii=False)
        )
        with self.assertRaises(HTTPException) as caught:
            revise_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn("too long", caught.exception.detail)

    @patch("backend.services.ad_workshop.get_client")
    def test_maps_rate_limit_and_no_credit_errors(self, get_client):
        client = Mock()
        get_client.return_value = client

        client.chat.completions_v2 = Mock(
            side_effect=ApiError(status_code=429, body={"message": "rate limit"})
        )
        with self.assertRaises(HTTPException) as caught:
            revise_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 429)
        self.assertIn("rate limit", caught.exception.detail.lower())

        client.chat.completions_v2 = Mock(
            side_effect=ApiError(status_code=402, body={"message": "credits"})
        )
        with self.assertRaises(HTTPException) as caught:
            revise_ad_content(self.request)
        self.assertEqual(caught.exception.status_code, 402)
        self.assertIn("no credits", caught.exception.detail.lower())


class ApiValidationTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.base = {
            "occasion": "New Year gifting",
            "profile": PROFILE,
            "recent_ads": [RECENT_AD],
        }
        self.revision_base = {
            "profile": PROFILE,
            "current_ad": RECENT_AD,
            "recent_ads": [STYLE_AD],
            "change_request": "Make the caption shorter.",
        }

    def test_blank_occasion_has_clear_message(self):
        response = self.client.post(
            "/api/ideas", json={**self.base, "occasion": "   "}
        )
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["detail"], "Describe the occasion first.")

    def test_more_than_three_recent_ads_are_rejected(self):
        response = self.client.post(
            "/api/ideas",
            json={**self.base, "recent_ads": [RECENT_AD] * 4},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("recent ads", response.json()["detail"].lower())

    def test_incomplete_profile_has_clear_message(self):
        response = self.client.post(
            "/api/ideas",
            json={**self.base, "profile": {**PROFILE, "products": " "}},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("project profile", response.json()["detail"].lower())

    def test_overlong_occasion_has_clear_message(self):
        response = self.client.post(
            "/api/ideas", json={**self.base, "occasion": "x" * 501}
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("occasion is too long", response.json()["detail"].lower())

    def test_missing_idea_has_clear_message(self):
        response = self.client.post("/api/ad-content", json=self.base)
        self.assertEqual(response.status_code, 422)
        self.assertEqual(
            response.json()["detail"], "Choose an idea before creating the ad."
        )

    def test_extra_fields_are_rejected(self):
        response = self.client.post(
            "/api/ideas", json={**self.base, "project_id": "prj_123"}
        )
        self.assertEqual(response.status_code, 422)

    @patch("backend.api.ads.generate_campaign_ideas")
    def test_supported_languages_are_accepted_and_unsupported_ones_rejected(
        self, service
    ):
        service.return_value = IdeasResponse(
            ideas=[
                AdIdea(title="One", reason="Reason one."),
                AdIdea(title="Two", reason="Reason two."),
                AdIdea(title="Three", reason="Reason three."),
            ]
        )
        tamil = self.client.post(
            "/api/ideas",
            json={
                **self.base,
                "profile": {**PROFILE, "language": "ta"},
            },
        )
        self.assertEqual(tamil.status_code, 200)

        unsupported = self.client.post(
            "/api/ideas",
            json={
                **self.base,
                "profile": {**PROFILE, "language": "fr"},
            },
        )
        self.assertEqual(unsupported.status_code, 422)
        self.assertEqual(
            unsupported.json()["detail"], "Please choose a supported language."
        )

    @patch("backend.services.ad_workshop.get_client")
    def test_idea_notes_can_be_enabled_for_one_call(self, get_client):
        client = fake_client(
            json.dumps(
                {
                    "different_project": False,
                    "ideas": [
                        {"title": "One", "reason": "Reason one."},
                        {"title": "Two", "reason": "Reason two."},
                        {"title": "Three", "reason": "Reason three."},
                    ],
                }
            )
        )
        get_client.return_value = client
        response = self.client.post(
            "/api/ideas", json={**self.base, "use_idea_notes": True}
        )
        self.assertEqual(response.status_code, 200)
        client.chat.completions_v2.assert_called_once()
        user_message = client.chat.completions_v2.call_args.kwargs["messages"][1][
            "content"
        ]
        self.assertIn("idea_notes_reference", user_message)

    @patch("backend.api.ads.generate_campaign_ideas")
    def test_ideas_route_returns_service_result(self, service):
        service.return_value = IdeasResponse(
            ideas=[
                AdIdea(title="One", reason="Reason one."),
                AdIdea(title="Two", reason="Reason two."),
                AdIdea(title="Three", reason="Reason three."),
            ]
        )
        response = self.client.post("/api/ideas", json=self.base)
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.json()["different_project"], False)
        self.assertEqual(len(response.json()["ideas"]), 3)
        service.assert_called_once()
        request = service.call_args.args[0]
        self.assertIsInstance(request, IdeasRequest)

    @patch("backend.api.ads.generate_campaign_ideas")
    def test_ideas_route_returns_different_project_result(self, service):
        service.return_value = IdeasResponse(different_project=True, ideas=[])
        response = self.client.post("/api/ideas", json=self.base)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"different_project": True, "ideas": []})
        service.assert_called_once()

    @patch("backend.api.ads.generate_ad_content")
    def test_ad_content_route_returns_service_result(self, service):
        service.return_value = GeneratedAdContent(
            instagram_caption="Caption",
            whatsapp_message="Message",
            video_script="Script",
            voiceover_script="Voice",
        )
        response = self.client.post(
            "/api/ad-content",
            json={
                **self.base,
                "idea": {"title": "One", "reason": "A reason."},
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "instagram_caption": "Caption",
                "whatsapp_message": "Message",
                "video_script": "Script",
                "voiceover_script": "Voice",
            },
        )
        service.assert_called_once()
        self.assertIsInstance(service.call_args.args[0], ContentRequest)

    def test_revision_blank_and_missing_change_request_have_clear_message(self):
        blank = self.client.post(
            "/api/revise-ad", json={**self.revision_base, "change_request": "   "}
        )
        self.assertEqual(blank.status_code, 422)
        self.assertEqual(
            blank.json()["detail"], "Describe the change you want first."
        )

        missing_payload = dict(self.revision_base)
        missing_payload.pop("change_request")
        missing = self.client.post("/api/revise-ad", json=missing_payload)
        self.assertEqual(missing.status_code, 422)
        self.assertEqual(
            missing.json()["detail"], "Describe the change you want first."
        )

    def test_revision_overlong_change_request_has_clear_message(self):
        response = self.client.post(
            "/api/revise-ad",
            json={**self.revision_base, "change_request": "x" * 501},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn(
            "change request is too long", response.json()["detail"].lower()
        )

    def test_revision_more_than_two_style_ads_are_rejected(self):
        response = self.client.post(
            "/api/revise-ad",
            json={**self.revision_base, "recent_ads": [STYLE_AD] * 3},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("recent ads", response.json()["detail"].lower())

    def test_revision_missing_current_ad_has_clear_message(self):
        payload = dict(self.revision_base)
        payload.pop("current_ad")
        response = self.client.post("/api/revise-ad", json=payload)
        self.assertEqual(response.status_code, 422)
        self.assertIn("saved ad", response.json()["detail"].lower())

    @patch("backend.api.ads.revise_ad_content")
    def test_revise_ad_route_returns_service_result(self, service):
        service.return_value = GeneratedAdContent(
            instagram_caption="Revised caption",
            whatsapp_message="Revised message",
            video_script="Revised script",
            voiceover_script="Revised voice",
        )
        response = self.client.post("/api/revise-ad", json=self.revision_base)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["instagram_caption"], "Revised caption")
        service.assert_called_once()
        self.assertIsInstance(service.call_args.args[0], AdRevisionRequest)


if __name__ == "__main__":
    unittest.main()
