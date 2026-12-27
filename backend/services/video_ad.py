"""Photo-to-video ad composition with FFmpeg."""

from __future__ import annotations

import logging
import subprocess
import tempfile
from pathlib import Path

from fastapi import HTTPException

from ..config import (
    FFMPEG_BIN,
    FFPROBE_BIN,
    VIDEO_MAX_SECONDS,
    MAX_OVERLAY_BYTES,
    MAX_PHOTO_BYTES,
    MAX_VIDEO_AUDIO_BYTES,
    VIDEO_DEFAULT_SECONDS,
    VIDEO_FPS,
    VIDEO_HEIGHT,
    VIDEO_MIN_SECONDS,
    VIDEO_TIMEOUT_SECONDS,
    VIDEO_WIDTH,
)

logger = logging.getLogger("autoad")

PHOTO_SUFFIX_BY_TYPE = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

AUDIO_SUFFIX_BY_TYPE = {
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/mp4": ".m4a",
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/opus": ".opus",
    "audio/aac": ".aac",
    "audio/flac": ".flac",
}


def _bare_content_type(content_type: str | None) -> str:
    return (content_type or "").split(";", 1)[0].strip().lower()


def _probe_audio_duration(audio_path: Path) -> float:
    try:
        completed = subprocess.run(
            [
                FFPROBE_BIN,
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(audio_path),
            ],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
    except FileNotFoundError:
        raise HTTPException(
            status_code=503,
            detail=(
                "Video creation is not available because FFmpeg is missing "
                "on this server."
            ),
        ) from None
    except (OSError, subprocess.SubprocessError):
        raise HTTPException(
            status_code=400,
            detail="Could not read that voiceover audio. Create it again or try a WAV file.",
        ) from None

    if completed.returncode != 0:
        logger.warning("ffprobe could not read video audio input")
        raise HTTPException(
            status_code=400,
            detail="Could not read that voiceover audio. Create it again or try a WAV file.",
        )

    try:
        duration = float((completed.stdout or "").strip().splitlines()[0])
    except (ValueError, IndexError):
        raise HTTPException(
            status_code=400,
            detail="Could not read that voiceover audio. Create it again or try a WAV file.",
        ) from None

    if duration <= 0:
        raise HTTPException(
            status_code=400,
            detail="That voiceover audio is empty. Create it again and try once more.",
        )
    return max(VIDEO_MIN_SECONDS, min(VIDEO_MAX_SECONDS, duration))


def _build_filter(has_overlay: bool) -> str:
    width = VIDEO_WIDTH
    height = VIDEO_HEIGHT
    # Crop to the vertical frame before zooming so CPU-only servers finish fast.
    base = (
        f"[0:v]scale={width}:{height}:force_original_aspect_ratio=increase:"
        f"flags=lanczos,crop={width}:{height},"
        "zoompan=z='min(zoom+0.00035,1.08)':"
        "x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':"
        f"d=1:s={width}x{height}:fps={VIDEO_FPS}[base]"
    )
    if has_overlay:
        return (
            f"{base};[base][1:v]overlay=0:0:format=auto,"
            "format=yuv420p[v]"
        )
    return f"{base};[base]format=yuv420p[v]"


def create_video_ad(
    *,
    photo_bytes: bytes,
    photo_content_type: str | None,
    overlay_bytes: bytes | None = None,
    audio_bytes: bytes | None = None,
    audio_content_type: str | None = None,
) -> bytes:
    if not photo_bytes:
        raise HTTPException(
            status_code=400,
            detail="The product photo is empty. Choose another photo.",
        )
    if len(photo_bytes) > MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Photo is too large. Choose a JPG, PNG or WebP under 8 MB.",
        )

    photo_type = _bare_content_type(photo_content_type)
    photo_suffix = PHOTO_SUFFIX_BY_TYPE.get(photo_type)
    if not photo_suffix:
        raise HTTPException(
            status_code=400,
            detail="Choose a JPG, PNG or WebP product photo.",
        )

    if overlay_bytes is not None:
        if not overlay_bytes:
            raise HTTPException(
                status_code=400,
                detail="The video text overlay was empty. Please try again.",
            )
        if len(overlay_bytes) > MAX_OVERLAY_BYTES:
            raise HTTPException(
                status_code=413,
                detail="The video text overlay is too large. Please try again.",
            )

    audio_suffix = None
    if audio_bytes is not None:
        if not audio_bytes:
            raise HTTPException(
                status_code=400,
                detail="The voiceover audio is empty. Create it again and try once more.",
            )
        if len(audio_bytes) > MAX_VIDEO_AUDIO_BYTES:
            raise HTTPException(
                status_code=413,
                detail="The voiceover audio is too large to add to the video.",
            )
        audio_suffix = AUDIO_SUFFIX_BY_TYPE.get(
            _bare_content_type(audio_content_type), ".wav"
        )

    with tempfile.TemporaryDirectory(prefix="autoad-video-") as temp_dir:
        work_dir = Path(temp_dir)
        photo_path = work_dir / f"photo{photo_suffix}"
        photo_path.write_bytes(photo_bytes)

        overlay_path: Path | None = None
        if overlay_bytes is not None:
            overlay_path = work_dir / "overlay.png"
            overlay_path.write_bytes(overlay_bytes)

        audio_path: Path | None = None
        if audio_bytes is not None:
            audio_path = work_dir / f"audio{audio_suffix}"
            audio_path.write_bytes(audio_bytes)

        duration = (
            _probe_audio_duration(audio_path)
            if audio_path is not None
            else VIDEO_DEFAULT_SECONDS
        )
        output_path = work_dir / "autoad-video.mp4"

        command = [
            FFMPEG_BIN,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-loop",
            "1",
            "-framerate",
            str(VIDEO_FPS),
            "-i",
            str(photo_path),
        ]
        if overlay_path is not None:
            # A looped overlay at matching FPS avoids framesync stalls on stills.
            command.extend(
                [
                    "-loop",
                    "1",
                    "-framerate",
                    str(VIDEO_FPS),
                    "-i",
                    str(overlay_path),
                ]
            )
        if audio_path is not None:
            command.extend(["-i", str(audio_path)])

        command.extend(["-filter_complex", _build_filter(overlay_path is not None)])
        command.extend(["-map", "[v]"])

        if audio_path is not None:
            audio_input_index = 2 if overlay_path is not None else 1
            command.extend(
                [
                    "-map",
                    f"{audio_input_index}:a:0",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "128k",
                    "-ar",
                    "44100",
                    "-ac",
                    "2",
                ]
            )

        command.extend(
            [
                "-t",
                f"{duration:.2f}",
                "-r",
                str(VIDEO_FPS),
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "23",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(output_path),
            ]
        )

        try:
            completed = subprocess.run(
                command,
                capture_output=True,
                timeout=VIDEO_TIMEOUT_SECONDS,
                check=False,
            )
        except FileNotFoundError:
            raise HTTPException(
                status_code=503,
                detail=(
                    "Video creation is not available because FFmpeg is missing "
                    "on this server."
                ),
            ) from None
        except subprocess.TimeoutExpired:
            logger.warning("FFmpeg timed out while creating a video ad")
            raise HTTPException(
                status_code=504,
                detail="Creating the video took too long. Try a shorter voiceover.",
            ) from None
        except OSError:
            logger.warning("Could not start FFmpeg")
            raise HTTPException(
                status_code=503,
                detail=(
                    "Video creation is not available because FFmpeg could not "
                    "start on this server."
                ),
            ) from None

        if completed.returncode != 0:
            error_text = (completed.stderr or b"").decode("utf-8", "replace")
            logger.warning(
                "FFmpeg failed to create video ad: %s",
                error_text.strip().splitlines()[-1][:300] if error_text.strip() else "unknown error",
            )
            raise HTTPException(
                status_code=422,
                detail=(
                    "Could not create the video ad from that photo or audio. "
                    "Try a JPG or PNG photo and a shorter voiceover."
                ),
            )

        try:
            video_bytes = output_path.read_bytes()
        except OSError:
            video_bytes = b""

    if not video_bytes:
        logger.warning("FFmpeg finished without producing a video file")
        raise HTTPException(
            status_code=500,
            detail="The video was created but came back empty. Please try again.",
        )
    return video_bytes
