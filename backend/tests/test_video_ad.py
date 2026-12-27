"""Tests for photo-to-video ad generation."""

from __future__ import annotations

import shutil
import struct
import subprocess
import tempfile
import unittest
import wave
import zlib
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.config import MAX_PHOTO_BYTES
from backend.main import app
from backend.services.video_ad import create_video_ad


def make_png(width: int, height: int, rgba=(220, 80, 40, 255)) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + kind
            + data
            + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        )

    rows = b"".join(
        b"\x00" + bytes(rgba) * width for _ in range(height)
    )
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(rows))
        + chunk(b"IEND", b"")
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


class VideoAdServiceTests(unittest.TestCase):
    def test_rejects_empty_oversized_and_wrong_type_photos_before_ffmpeg(self):
        with self.assertRaises(HTTPException) as caught:
            create_video_ad(photo_bytes=b"", photo_content_type="image/png")
        self.assertEqual(caught.exception.status_code, 400)

        with self.assertRaises(HTTPException) as caught:
            create_video_ad(
                photo_bytes=b"x" * (MAX_PHOTO_BYTES + 1),
                photo_content_type="image/png",
            )
        self.assertEqual(caught.exception.status_code, 413)

        with self.assertRaises(HTTPException) as caught:
            create_video_ad(photo_bytes=b"abc", photo_content_type="image/gif")
        self.assertEqual(caught.exception.status_code, 400)
        self.assertIn("JPG, PNG or WebP", caught.exception.detail)

        with self.assertRaises(HTTPException) as caught:
            create_video_ad(
                photo_bytes=b"abc",
                photo_content_type="image/png",
                audio_bytes=b"",
                audio_content_type="audio/wav",
            )
        self.assertEqual(caught.exception.status_code, 400)
        self.assertIn("voiceover audio is empty", caught.exception.detail)

    @patch("backend.services.video_ad.subprocess.run")
    def test_builds_one_ffmpeg_command_with_overlay_and_audio(self, run_mock):
        calls = []

        def fake_run(command, **kwargs):
            calls.append((command, kwargs))
            if command[0] == "ffprobe":
                return SimpleNamespace(returncode=0, stdout="9.5\n", stderr="")
            Path(command[-1]).write_bytes(b"fake-mp4-bytes")
            return SimpleNamespace(returncode=0, stdout="", stderr=b"")

        run_mock.side_effect = fake_run

        result = create_video_ad(
            photo_bytes=make_png(8, 8),
            photo_content_type="image/png",
            overlay_bytes=make_png(8, 8, (0, 0, 0, 0)),
            audio_bytes=make_wav(1),
            audio_content_type="audio/wav",
        )

        self.assertEqual(result, b"fake-mp4-bytes")
        self.assertEqual(len(calls), 2)
        ffprobe_command = calls[0][0]
        self.assertIn("format=duration", ffprobe_command)
        ffmpeg_command, ffmpeg_kwargs = calls[1]
        self.assertIn("-filter_complex", ffmpeg_command)
        filter_value = ffmpeg_command[ffmpeg_command.index("-filter_complex") + 1]
        self.assertIn("zoompan", filter_value)
        self.assertIn("overlay", filter_value)
        self.assertIn("yuv420p", filter_value)
        self.assertIn("-map", ffmpeg_command)
        self.assertIn("2:a:0", ffmpeg_command)
        self.assertIn("9.50", ffmpeg_command)
        self.assertIn("libx264", ffmpeg_command)
        self.assertEqual(ffmpeg_kwargs["timeout"], 90)

    @patch("backend.services.video_ad.subprocess.run")
    def test_works_without_overlay_or_audio(self, run_mock):
        seen = []

        def fake_run(command, **kwargs):
            seen.append(command)
            Path(command[-1]).write_bytes(b"fake-mp4-bytes")
            return SimpleNamespace(returncode=0, stdout="", stderr=b"")

        run_mock.side_effect = fake_run
        result = create_video_ad(
            photo_bytes=make_png(8, 8),
            photo_content_type="image/jpeg",
        )
        self.assertEqual(result, b"fake-mp4-bytes")
        self.assertEqual(len(seen), 1)
        command = seen[0]
        filter_value = command[command.index("-filter_complex") + 1]
        self.assertNotIn("overlay", filter_value)
        self.assertNotIn("aac", command)
        self.assertIn("8.00", command)

    @patch("backend.services.video_ad.subprocess.run")
    def test_missing_ffmpeg_and_ffmpeg_failure_have_clear_errors(self, run_mock):
        run_mock.side_effect = FileNotFoundError
        with self.assertRaises(HTTPException) as caught:
            create_video_ad(photo_bytes=make_png(8, 8), photo_content_type="image/png")
        self.assertEqual(caught.exception.status_code, 503)
        self.assertIn("FFmpeg", caught.exception.detail)

        run_mock.side_effect = None
        run_mock.return_value = SimpleNamespace(
            returncode=1, stdout=b"", stderr=b"Invalid data found"
        )
        with self.assertRaises(HTTPException) as caught:
            create_video_ad(photo_bytes=make_png(8, 8), photo_content_type="image/png")
        self.assertEqual(caught.exception.status_code, 422)
        self.assertIn("Could not create the video ad", caught.exception.detail)

        run_mock.side_effect = subprocess.TimeoutExpired(cmd="ffmpeg", timeout=90)
        with self.assertRaises(HTTPException) as caught:
            create_video_ad(photo_bytes=make_png(8, 8), photo_content_type="image/png")
        self.assertEqual(caught.exception.status_code, 504)
        self.assertIn("too long", caught.exception.detail)


class VideoAdApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_missing_photo_has_clear_message(self):
        response = self.client.post("/api/video-ad")
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["detail"], "Choose a product photo first.")

    def test_rejects_wrong_photo_type_and_empty_photo(self):
        wrong = self.client.post(
            "/api/video-ad",
            files={"photo": ("movie.gif", b"GIF89a", "image/gif")},
        )
        self.assertEqual(wrong.status_code, 400)
        self.assertIn("JPG, PNG or WebP", wrong.json()["detail"])

        empty = self.client.post(
            "/api/video-ad",
            files={"photo": ("empty.png", b"", "image/png")},
        )
        self.assertEqual(empty.status_code, 400)
        self.assertIn("empty", empty.json()["detail"])

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg is not installed")
    def test_creates_an_mp4_with_photo_and_transparent_overlay(self):
        photo = make_png(96, 120)
        overlay = make_png(72, 128, (0, 0, 0, 0))
        response = self.client.post(
            "/api/video-ad",
            files={
                "photo": ("product.png", photo, "image/png"),
                "overlay": ("overlay.png", overlay, "image/png"),
            },
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers["content-type"], "video/mp4")
        self.assertIn("autoad-video.mp4", response.headers["content-disposition"])
        self.assertGreater(len(response.content), 1000)
        self.assertEqual(response.content[4:8], b"ftyp")


if __name__ == "__main__":
    unittest.main()
