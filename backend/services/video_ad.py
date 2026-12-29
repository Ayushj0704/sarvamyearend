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



def _build_multi_scene_filter(segment_durations: list[float]) -> str:
    """Fast-cut vertical motion using one photo and one transparent overlay per beat."""
    width = VIDEO_WIDTH
    height = VIDEO_HEIGHT
    count = len(segment_durations)
    split_outputs = "".join(f"[p{index}]" for index in range(count))
    filters = [
        f"[0:v]scale={width}:{height}:force_original_aspect_ratio=increase:"
        f"flags=lanczos,crop={width}:{height},split={count}{split_outputs}"
    ]
    for index, seconds in enumerate(segment_durations):
        if index % 2 == 0:
            zoom = "zoompan=z='min(zoom+0.0025,1.22)'"
        else:
            zoom = "zoompan=z='max(1.22-0.004*on,1.0)'"
        filters.append(
            f"[p{index}]{zoom}"
            ":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
            f":d=1:s={width}x{height}:fps={VIDEO_FPS},"
            f"trim=duration={seconds:.3f},setpts=PTS-STARTPTS[b{index}]"
        )
        filters.append(
            f"[b{index}][{index + 1}:v]overlay=0:0:format=auto,"
            f"fade=t=in:st=0:d=0.14,fade=t=out:st={max(0.0, seconds - 0.16):.3f}:d=0.16,"
            f"trim=duration={seconds:.3f},setpts=PTS-STARTPTS[s{index}]"
        )
    joined = "".join(f"[s{index}]" for index in range(count))
    filters.append(f"{joined}concat=n={count}:v=1:a=0,format=yuv420p[v]")
    return ";".join(filters)

def create_video_ad(
    *,
    photo_bytes: bytes,
    photo_content_type: str | None,
    overlay_bytes: bytes | None = None,
    overlay_bytes_list: list[bytes] | None = None,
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

    overlays: list[bytes] = []
    if overlay_bytes_list:
        overlays = [item for item in overlay_bytes_list if item is not None]
    elif overlay_bytes is not None:
        overlays = [overlay_bytes]
    if len(overlays) > 4:
        raise HTTPException(
            status_code=400,
            detail="A video can use at most 4 text scenes.",
        )
    for item in overlays:
        if not item:
            raise HTTPException(
                status_code=400,
                detail="The video text overlay was empty. Please try again.",
            )
        if len(item) > MAX_OVERLAY_BYTES:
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

        overlay_paths: list[Path] = []
        for index, item in enumerate(overlays):
            path = work_dir / f"overlay-{index}.png"
            path.write_bytes(item)
            overlay_paths.append(path)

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

        multi_scene = len(overlay_paths) > 1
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
        for overlay_path in overlay_paths:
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

        if multi_scene:
            scene_count = len(overlay_paths)
            base_seconds = duration / scene_count
            segment_durations = [
                base_seconds if index < scene_count - 1 else max(0.1, duration - base_seconds * (scene_count - 1))
                for index in range(scene_count)
            ]
            filter_complex = _build_multi_scene_filter(segment_durations)
        else:
            filter_complex = _build_filter(bool(overlay_paths))
        command.extend(["-filter_complex", filter_complex])
        command.extend(["-map", "[v]"])

        if audio_path is not None:
            audio_input_index = len(overlay_paths) + 1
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


def _beta_frame_filter(index: int, total_duration: float) -> str:
    width = VIDEO_WIDTH
    height = VIDEO_HEIGHT
    return (
        f"[{index}:v]split[{index}a][{index}b];"
        f"[{index}a]scale={width}:{height}:force_original_aspect_ratio=increase,"
        f"crop={width}:{height},gblur=sigma=26,eq=brightness=-0.04[bg{index}];"
        f"[{index}b]scale={width - 80}:{height - 240}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black@0[fg{index}];"
        f"[bg{index}][fg{index}]overlay=(W-w)/2:(H-h)/2:format=auto,"
        f"zoompan=z='min(zoom+0.00022,1.06)':"
        f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':"
        f"d=1:s={width}x{height}:fps={VIDEO_FPS},"
        f"trim=duration={total_duration:.3f},setpts=PTS-STARTPTS,"
        f"format=yuv420p[v{index}]"
    )


def create_beta_video(
    *,
    frame_bytes: bytes,
    frame_content_type: str | None,
    second_frame_bytes: bytes | None = None,
    second_frame_content_type: str | None = None,
    audio_bytes: bytes | None = None,
    audio_content_type: str | None = None,
) -> bytes:
    """Create a basic Beta video from one or two AI poster frames.

    Frames are fitted over a softly blurred vertical background with a slow
    push-in and a gentle crossfade. Optional Bulbul voiceover is muxed in.
    """
    frames: list[tuple[bytes, str | None]] = [(frame_bytes, frame_content_type)]
    if second_frame_bytes:
        frames.append((second_frame_bytes, second_frame_content_type))
    if not frame_bytes:
        raise HTTPException(
            status_code=400,
            detail="Generate an AI poster first, then create the beta video.",
        )
    prepared_paths: list[tuple[bytes, str]] = []
    for item, content_type in frames:
        if not item:
            raise HTTPException(status_code=400, detail="A video frame was empty.")
        if len(item) > MAX_PHOTO_BYTES:
            raise HTTPException(
                status_code=413,
                detail="That frame is too large for the beta video. Use a smaller image.",
            )
        suffix = PHOTO_SUFFIX_BY_TYPE.get(_bare_content_type(content_type))
        if not suffix:
            raise HTTPException(
                status_code=400,
                detail="Beta video frames must be PNG, JPG or WebP images.",
            )
        prepared_paths.append((item, suffix))

    audio_suffix: str | None = None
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

    with tempfile.TemporaryDirectory(prefix="autoad-beta-video-") as temp_dir:
        work_dir = Path(temp_dir)
        frame_paths: list[Path] = []
        for index, (raw, suffix) in enumerate(prepared_paths):
            path = work_dir / f"frame-{index}{suffix}"
            path.write_bytes(raw)
            frame_paths.append(path)
        audio_path: Path | None = None
        if audio_bytes is not None:
            audio_path = work_dir / f"audio{audio_suffix}"
            audio_path.write_bytes(audio_bytes)
        duration = (
            _probe_audio_duration(audio_path)
            if audio_path is not None
            else VIDEO_DEFAULT_SECONDS
        )
        output_path = work_dir / "autoad-beta-video.mp4"
        command = [FFMPEG_BIN, "-y", "-hide_banner", "-loglevel", "error"]
        for path in frame_paths:
            command.extend(
                [
                    "-loop",
                    "1",
                    "-framerate",
                    str(VIDEO_FPS),
                    "-t",
                    f"{duration:.3f}",
                    "-i",
                    str(path),
                ]
            )
        if audio_path is not None:
            command.extend(["-i", str(audio_path)])

        filters = [_beta_frame_filter(index, duration) for index in range(len(frame_paths))]
        if len(frame_paths) == 1:
            video_label = "v0"
        else:
            fade = min(0.8, max(0.3, duration * 0.12))
            offset = max(0.1, duration / 2 - fade / 2)
            filters.append(
                f"[v0][v1]xfade=transition=fade:duration={fade:.3f}:"
                f"offset={offset:.3f},format=yuv420p[v]"
            )
            video_label = "v"
        command.extend(["-filter_complex", ";".join(filters), "-map", f"[{video_label}]"])
        if audio_path is not None:
            audio_index = len(frame_paths)
            command.extend(
                [
                    "-map",
                    f"{audio_index}:a:0",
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
                detail="Video creation is not available because FFmpeg is missing on this server.",
            ) from None
        except subprocess.TimeoutExpired:
            raise HTTPException(
                status_code=504,
                detail="Creating the beta video took too long. Try a shorter voiceover.",
            ) from None
        except OSError:
            raise HTTPException(
                status_code=503,
                detail="Video creation is not available because FFmpeg could not start.",
            ) from None
        if completed.returncode != 0:
            error_text = (completed.stderr or b"").decode("utf-8", "replace")
            logger.warning(
                "FFmpeg failed to create beta video: %s",
                error_text.strip().splitlines()[-1][:300]
                if error_text.strip()
                else "unknown error",
            )
            raise HTTPException(
                status_code=422,
                detail="Could not create the beta video from these frames or audio. Try again.",
            )
        try:
            video_bytes = output_path.read_bytes()
        except OSError:
            video_bytes = b""
    if not video_bytes:
        raise HTTPException(
            status_code=500,
            detail="The beta video came back empty. Please try again.",
        )
    return video_bytes
