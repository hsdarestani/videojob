import subprocess, json, shutil
from pathlib import Path
from celery import shared_task
from django.conf import settings
from .models import Asset


def run(*args, timeout=90):
    return subprocess.run(args, capture_output=True, check=True, timeout=timeout).stdout


def scan(path):
    # Fail closed. Synthetic fixtures may explicitly bypass scanning only in local development.
    if settings.DEV and settings.env.get("VJ_SYNTHETIC_MEDIA") == "1":
        return
    run("clamdscan", "--stream", "--no-summary", str(path))


def transcode(path, out, limit):
    opts = [
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,matroska,webm",
        "-i",
        str(path),
    ]
    info = json.loads(
        run(
            "ffprobe",
            "-v",
            "error",
            "-show_format",
            "-show_streams",
            "-of",
            "json",
            *opts,
            timeout=12,
        )
    )
    seconds = float(info["format"]["duration"])
    stream = next(s for s in info["streams"] if s["codec_type"] == "video")
    if not 0 < seconds <= limit or stream["width"] * stream["height"] > 4096 * 2160:
        raise ValueError()
    out.mkdir(parents=True, exist_ok=True)
    master = "#EXTM3U\n#EXT-X-VERSION:3\n"
    for width, rate in [(360, 480), (720, 1550)]:
        run(
            "ffmpeg",
            "-v",
            "error",
            "-nostdin",
            "-y",
            "-threads",
            "1",
            *opts,
            "-t",
            str(limit),
            "-map_metadata",
            "-1",
            "-map",
            "0:v:0",
            "-map",
            "0:a:0?",
            "-vf",
            f"scale={width}:{width * 16 // 9}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad={width}:{width * 16 // 9}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24",
            "-pix_fmt",
            "yuv420p",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-threads",
            "1",
            "-b:v",
            f"{rate}k",
            "-g",
            "96",
            "-sc_threshold",
            "0",
            "-c:a",
            "aac",
            "-b:a",
            "96k",
            "-f",
            "hls",
            "-hls_time",
            "4",
            "-hls_playlist_type",
            "vod",
            str(out / f"{width}.m3u8"),
            timeout=480,
        )
        master += f"#EXT-X-STREAM-INF:BANDWIDTH={(rate + 160) * 1000},RESOLUTION={width}x{width * 16 // 9}\n{width}.m3u8\n"
    (out / "index.m3u8").write_text(master)
    return seconds


@shared_task(soft_time_limit=1060, time_limit=1100)
def process(pk):
    if not Asset.objects.filter(pk=pk, state="queued").update(state="processing"):
        return
    a = Asset.objects.get(pk=pk)
    out = settings.MEDIA_ROOT / "hls" / str(pk)
    try:
        path = Path(a.file.path)
        scan(path)
        if a.kind in ["cv", "certificate"]:
            with path.open("rb") as source:
                if source.read(5) != b"%PDF-":
                    raise ValueError()
        else:
            a.duration = transcode(path, out, 90 if a.kind == "intro" else 180)
        if not Asset.objects.filter(pk=pk).update(state="ready", duration=a.duration):
            shutil.rmtree(out, ignore_errors=True)
    except Exception:
        shutil.rmtree(out, ignore_errors=True)
        Asset.objects.filter(pk=pk).update(state="quarantine")


@shared_task(soft_time_limit=20, time_limit=25)
def deliver_link(recipient_key, purpose, language):
    from django.utils.crypto import salted_hmac, constant_time_compare
    from .identity import deliver

    for email in settings.IDENTITY_RECIPIENTS:
        if constant_time_compare(
            salted_hmac("identity-limit", email, algorithm="sha256").hexdigest(),
            recipient_key,
        ):
            deliver(email, purpose, language)
            break
