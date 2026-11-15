import asyncio
import io
import json
import re
import wave
from dataclasses import dataclass
from pathlib import Path

from museum.modules.analysis.config import WINDOW_MS


class MediaError(Exception):
    pass


async def command(*args: str, limit_seconds: int = 180) -> tuple[bytes, bytes]:
    process = await asyncio.create_subprocess_exec(
        *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
    )
    try:
        async with asyncio.timeout(limit_seconds):
            output, diagnostics = await process.communicate()
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()
    if process.returncode:
        raise MediaError("媒体无法解码或转码")
    return output, diagnostics


async def make_preview(source: Path, preview: Path) -> None:
    # 统一时间轴和浏览器编解码格式；限制外部协议，上传文件不能引用网络媒体。
    await command(
        "ffmpeg",
        "-nostdin",
        "-loglevel",
        "error",
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,matroska,webm,avi",
        "-i",
        str(source),
        "-map",
        "0:V:0",
        "-map",
        "0:a:0?",
        "-map_metadata",
        "-1",
        "-vf",
        "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,fps=25",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-threads",
        "2",
        "-preset",
        "veryfast",
        "-crf",
        "24",
        "-c:a",
        "aac",
        "-ac",
        "2",
        "-b:a",
        "96k",
        "-movflags",
        "+faststart",
        "-y",
        str(preview),
        limit_seconds=4 * 3600,
    )


@dataclass(frozen=True)
class MediaInfo:
    duration_ms: int
    audio: bool


async def media_info(path: Path) -> MediaInfo:
    data, _ = await command(
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,nb_frames",
        "-of",
        "json",
        str(path),
    )
    streams = json.loads(data)["streams"]
    frames = next((int(s["nb_frames"]) for s in streams if s["codec_type"] == "video"), 0)
    if not frames:
        raise MediaError("没有可读取的视频画面")
    return MediaInfo(frames * 40, any(s["codec_type"] == "audio" for s in streams))


def windows(duration_ms: int) -> list[tuple[int, int]]:
    return [(t, min(t + WINDOW_MS, duration_ms)) for t in range(0, duration_ms, WINDOW_MS)]


async def sample_times(path: Path, start: int, end: int) -> list[int]:
    # 预览固定为 25fps。保留覆盖帧，再补上本段的首个显著镜头切换。
    length = end - start
    coverage = {start + (length * i // 6 // 40) * 40 for i in (1, 3, 5)}
    _, diagnostic = await command(
        "ffmpeg",
        "-nostdin",
        "-hide_banner",
        "-nostats",
        "-ss",
        str(start / 1000),
        "-t",
        str(length / 1000),
        "-i",
        str(path),
        "-an",
        "-vf",
        "scale=160:-2,select='gt(scene,0.35)',showinfo",
        "-frames:v",
        "1",
        "-f",
        "null",
        "-",
    )
    match = re.search(rb"pts_time:\s*([\d.]+)", diagnostic)
    if match:
        t = start + round(float(match[1]) * 25) * 40
        if start <= t < end:
            coverage.add(t)
    return sorted(coverage)


async def read_frames(path: Path, times: list[int]) -> list[bytes]:
    frames = []
    for t in times:
        data, _ = await command(
            "ffmpeg",
            "-nostdin",
            "-v",
            "error",
            "-ss",
            str(t / 1000),
            "-i",
            str(path),
            "-frames:v",
            "1",
            "-vf",
            "scale='min(768,iw)':-2",
            "-threads",
            "1",
            "-q:v",
            "4",
            "-c:v",
            "mjpeg",
            "-f",
            "image2pipe",
            "-",
        )
        if not data:
            raise MediaError("片段中没有可读取的帧")
        frames.append(data)
    return frames


async def read_audio(path: Path, start: int, end: int) -> bytes:
    data, _ = await command(
        "ffmpeg",
        "-nostdin",
        "-v",
        "error",
        "-ss",
        str(start / 1000),
        "-t",
        str((end - start) / 1000),
        "-i",
        str(path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        "-f",
        "s16le",
        "-",
    )
    if not data or not any(data):
        return b""
    stream = io.BytesIO()
    with wave.open(stream, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", ""))
        wav.writeframes(data)
    return stream.getvalue()
