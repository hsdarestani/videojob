import json
import re
import subprocess
import sys
from fractions import Fraction
from pathlib import Path
from tempfile import TemporaryDirectory, TemporaryFile
from zipfile import ZIP_STORED, ZipFile

from celery import shared_task
from os import environ

from django.conf import settings
from django.core.files import File

from .asset_store import delete_files, derivative
from .content_review import inspect_video
from .models import Asset, Audit
from .push import dispatch_interview_push  # noqa: F401

HERE = Path(__file__).resolve().parent
MIB = 1024**2


def run(*args, timeout=90):
    # Bound output on disk as well as RAM. Pass no broker/database credentials,
    # inherited descriptors, terminal, proxy URLs or host-specific codec settings.
    with TemporaryFile() as output:
        subprocess.run(
            [
                sys.executable,
                "-I",
                "-S",
                str(HERE / "media_child.py"),
                str(timeout),
                *args,
            ],
            stdin=subprocess.DEVNULL,
            stdout=output,
            stderr=subprocess.DEVNULL,
            check=True,
            close_fds=True,
            timeout=timeout,
            env={
                "PATH": "/usr/local/bin:/usr/bin:/bin",
                "LC_ALL": "C.UTF-8",
                "MALLOC_ARENA_MAX": "2",
                "OPENBLAS_NUM_THREADS": "1",
                "OMP_NUM_THREADS": "1",
            },
        )
        output.seek(0)
        data = output.read(128 * 1024 + 1)
        if len(data) > 128 * 1024:
            raise ValueError("Invalid worker output")
        return data


def scan(path):
    if (
        settings.DEV
        and not settings.SANDBOX
        and environ.get("VJ_SYNTHETIC_MEDIA") == "1"
    ):
        return
    if not settings.DEV and not settings.SANDBOX and environ.get("VJ_PRIVATE_SCANNER") == "1":
        from .scanner import inspect_upload

        return inspect_upload(path)
    run("clamdscan", "--stream", "--no-summary", str(path), timeout=45)


def overlay(recipe, path, width):
    if not recipe:
        return ""
    style = recipe["template"]
    placement = recipe.get("placement", "template")
    top = placement == "top" or (placement == "template" and style == "sun")
    position = 0.12 if top else 0.76
    color = {"sun": "0xf9cb47", "night": "0x0d2151", "plain": "black"}[style]
    ink = "black" if style == "sun" else "white"
    prefix = f",drawbox=x=0:y=ih*{position}:w=iw:h=ih*0.09:color={color}@0.9:t=fill"
    if not recipe["caption"]:
        return "" if style == "plain" else prefix
    # Caption stays outside the filter expression and cannot expand FFmpeg directives.
    (path.parent / "caption.txt").write_text(recipe["caption"], encoding="utf-8")
    return prefix + (",drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:"
                     f"textfile={path.parent}/caption.txt:expansion=none:fontsize={width // 24}:"
                     f"fontcolor={ink}:x=(w-tw)/2:y=h*{position}+(h*0.09-th)/2")


def portrait(recipe, path, width, *, motion=False):
    height = width * 16 // 9
    fill = recipe and recipe.get("framing") == "fill"
    aspect = "increase" if fill else "decrease"
    shape = f"crop={width}:{height}" if fill else f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2"
    filters = [
        f"scale={width}:{height}:force_original_aspect_ratio={aspect}:force_divisible_by=2",
        shape,
        "setsar=1",
    ]
    if motion:
        filters.insert(0, "fps=24")
    return ",".join(filters) + overlay(recipe, path, width)


def transcode(path, out, limit, recipe=None):
    with path.open("rb") as source:
        header = source.read(12)
    if header[4:8] == b"ftyp":
        container = "mov"
    elif header[:4] == b"\x1aE\xdf\xa3":
        container = "matroska"
    else:
        raise ValueError("Expected an MP4 or Matroska container")
    opts = [
        "-max_alloc",
        str(64 * MIB),
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,matroska,webm",
        "-codec_whitelist",
        "h264,hevc,vp8,vp9,aac,opus,vorbis",
        "-max_streams",
        "2",
        "-analyzeduration",
        "5000000",
        "-probesize",
        str(8 * MIB),
        "-threads",
        "1",
        "-f",
        container,
        "-i",
        str(path),
    ]
    info = json.loads(
        run(
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration:stream=codec_type,codec_name,duration,width,height,"
            "avg_frame_rate,channels,sample_rate:stream_disposition=attached_pic",
            "-of",
            "json",
            *opts,
            timeout=12,
        )
    )
    seconds = float(info["format"]["duration"])
    videos = [s for s in info["streams"] if s["codec_type"] == "video"]
    audio = [s for s in info["streams"] if s["codec_type"] == "audio"]
    if (
        not 0 < seconds <= limit
        or len(videos) != 1
        or len(audio) > 1
        or len(info["streams"]) != len(videos) + len(audio)
        or any(
            not 0 < float(s.get("duration", seconds)) <= limit for s in info["streams"]
        )
        or any(
            not 0 < s["channels"] <= 2 or not 0 < int(s["sample_rate"]) <= 96000
            for s in audio
        )
    ):
        raise ValueError("Invalid media streams")
    stream = videos[0]
    if (
        stream["disposition"]["attached_pic"]
        or not 0 < stream["width"] <= 4096
        or not 0 < stream["height"] <= 4096
        or stream["width"] * stream["height"] > 4096 * 2160
        or not 0 < Fraction(stream["avg_frame_rate"]) <= 120
    ):
        raise ValueError("Unsupported video")
    out.mkdir(parents=True, exist_ok=True)
    master = "#EXTM3U\n#EXT-X-VERSION:3\n"
    command = [
        "ffmpeg",
        "-cpucount",
        "1",
        "-v",
        "error",
        "-xerror",
        "-nostdin",
        "-y",
        "-filter_threads",
        "1",
        *opts,
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-map",
        "0:v:0",
    ]
    if recipe:
        if recipe["end"] > seconds + 0.05:
            raise ValueError("Edit exceeds source")
        command += ["-ss", str(recipe["start"])]
        limit = seconds = recipe["end"] - recipe["start"]
    run(
        *command,
        "-vf",
        portrait(recipe, path, 360),
        "-threads",
        "1",
        "-frames:v",
        "1",
        "-c:v",
        "mjpeg",
        "-update",
        "1",
        str(out / "thumbnail.jpg"),
        timeout=15,
    )
    for width, rate in [(360, 480), (720, 1550)]:
        run(
            *command,
            "-t",
            str(limit),
            *(["-an"] if recipe and recipe.get("muted") else ["-map", "0:a:0?"]),
            "-vf",
            portrait(recipe, path, width, motion=True),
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
            "-maxrate",
            f"{rate}k",
            "-bufsize",
            f"{rate * 2}k",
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
            timeout=460,
        )
        playlist = (out / f"{width}.m3u8").read_text()
        segments = [s for s in playlist.splitlines() if s.endswith(".ts")]
        if not 1 <= len(segments) <= 48 or "#EXT-X-ENDLIST" not in playlist:
            raise ValueError("Incomplete rendition")
        for segment in segments:
            if (
                not re.fullmatch(rf"{width}[0-9]+\.ts", segment)
                or not (out / segment).stat().st_size
            ):
                raise ValueError("Invalid segment")
        master += f"#EXT-X-STREAM-INF:BANDWIDTH={(rate + 200) * 1000},RESOLUTION={width}x{width * 16 // 9}\n{width}.m3u8\n"
    if not (out / "thumbnail.jpg").stat().st_size:
        raise ValueError("Missing poster")
    (out / "index.m3u8").write_text(master)
    return seconds


def decode_image(path, target, size):
    with path.open("rb") as src:
        header = src.read(8)
    codec = "png" if header == b"\x89PNG\r\n\x1a\n" else "mjpeg" if header.startswith(b"\xff\xd8\xff") else None
    if not codec:
        raise ValueError("Expected JPEG or PNG")
    opts = ["-max_alloc", str(48 * MIB), "-protocol_whitelist", "file",
            "-threads", "1", "-f", "png_pipe" if codec == "png" else "jpeg_pipe",
            "-codec_whitelist", codec, "-i", str(path)]
    info = json.loads(run("ffprobe", "-v", "error", "-show_entries",
                          "stream=width,height", "-of", "json", *opts, timeout=8))
    stream, = info["streams"]
    if not 0 < stream["width"] * stream["height"] <= 8_000_000:
        raise ValueError("Image too large")
    run("ffmpeg", "-v", "error", "-xerror", "-nostdin", "-filter_threads", "1", *opts,
        "-map_metadata", "-1", "-frames:v", "1", "-threads", "1", "-vf",
        f"scale={size}:{size}:force_original_aspect_ratio=decrease", "-update", "1", str(target), timeout=12)
    if not target.stat().st_size:
        raise ValueError("Missing image")


def build_slideshow(source, tmp, recipe):
    scenes = recipe["captions"]
    duration = recipe["seconds"]
    if not 2 <= len(scenes) <= 6 or not 2 <= duration <= 6:
        raise ValueError("Invalid story")
    filenames = []
    with ZipFile(source) as archive:
        members = archive.infolist()
        if len(members) != len(scenes):
            raise ValueError("Unexpected archive entries")
        for index, (member, caption) in enumerate(zip(members, scenes)):
            if member.filename != f"{index}.image" or member.compress_type != ZIP_STORED or not 0 < member.file_size <= 4 * MIB:
                raise ValueError("Invalid image archive")
            path = tmp / member.filename
            with archive.open(member) as original:
                path.write_bytes(original.read(4 * MIB + 1))
            scan(path)
            image = tmp / f"{index}.jpg"
            decode_image(path, image, 1280)
            filename = f"scene_{index}.mp4"
            run("ffmpeg", "-v", "error", "-xerror", "-nostdin", "-filter_threads", "1", "-loop", "1",
                "-framerate", "24", "-threads", "1", "-i", str(image), "-t", str(duration),
                "-map_metadata", "-1", "-vf", portrait({**recipe, "caption": caption}, path, 720, motion=True),
                "-c:v", "libx264", "-threads", "1", "-preset", "veryfast", "-crf", "24", "-maxrate", "700k",
                "-bufsize", "1400k", "-pix_fmt", "yuv420p", "-an", str(tmp / filename), timeout=45)
            filenames.append(filename)
    playlist = tmp / "scenes.txt"
    playlist.write_text("".join(f"file {filename}\n" for filename in filenames), encoding="ascii")
    movie = tmp / "story.mp4"
    run("ffmpeg", "-v", "error", "-xerror", "-nostdin", "-protocol_whitelist", "file", "-f", "concat",
        "-safe", "1", "-i", str(playlist), "-map_metadata", "-1", "-c", "copy", str(movie), timeout=15)
    return movie


def prepare(asset, tmp):
    document = asset.kind in ("cv", "certificate")
    still = asset.recipe and asset.recipe["source"] == "still"
    slideshow = asset.recipe and asset.recipe["source"] == "slideshow"
    image = asset.kind in ("photo", "logo") or still
    if not document and not image and asset.kind not in ("intro", "job"):
        raise ValueError("Unsupported upload kind")
    path = tmp / "source"
    out = tmp / "derived"
    out.mkdir()
    with asset.file.open("rb") as src, path.open("xb") as dest:
        while chunk := src.read(256 * 1024):
            if dest.tell() + len(chunk) > (4 if image else 10 if document else 25 if slideshow else 100) * MIB:
                raise ValueError("Source too large")
            dest.write(chunk)
    if not slideshow:
        scan(path)
    if slideshow:
        if asset.kind != "job":
            raise ValueError("Invalid video kind for a story")
        asset.duration = transcode(build_slideshow(path, tmp, asset.recipe), out, 37)
    elif image:
        target = out / "image.jpg"
        decode_image(path, target, 512)
        if still:
            movie = tmp / "still.mp4"
            run("ffmpeg", "-v", "error", "-nostdin", "-loop", "1", "-framerate", "24",
                "-i", str(target), "-t", str(asset.recipe["end"]), "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2",
                "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p", str(movie), timeout=30)
            target.unlink()
            asset.duration = transcode(movie, out, 180, asset.recipe)
    elif document:
        preview = run(
            sys.executable,
            "-P",
            "-B",
            str(HERE / "pdf_preview.py"),
            str(path),
            timeout=12,
        )
        if asset.kind == "cv":
            (out / "preview.txt").write_bytes(preview)
    else:
        asset.duration = transcode(path, out, 90 if asset.kind == "intro" else 180, asset.recipe)
    if sum(f.stat().st_size for f in out.iterdir()) > 72 * MIB:
        raise ValueError("Renditions exceed quota")
    return out


@shared_task(soft_time_limit=1060, time_limit=1100)
def process(pk):
    if not Asset.objects.filter(pk=pk, state="queued").update(state="processing"):
        return
    a = Asset.objects.filter(pk=pk).first()
    if not a:
        return
    # Derive paths from the database UUID, never from task text.
    storage = a.file.storage
    try:
        with TemporaryDirectory() as tmp:
            out = prepare(a, Path(tmp))
            reason = inspect_video(a, out, run, use_ocr=environ.get("VJ_MODERATION_OCR") == "1")
            for path in out.iterdir():
                key = derivative(a.pk, path.name)
                with path.open("rb") as src:
                    stored = storage.save(key, File(src))
                    if stored != key:
                        storage.delete(stored)
                        raise ValueError("Storage collision")
            from django.db import transaction

            with transaction.atomic():
                if Asset.objects.filter(pk=a.pk, state="processing").update(
                    state="held" if reason else "ready",
                    duration=a.duration, moderation_note=reason,
                ):
                    if reason:
                        Audit.objects.create(action="asset.review.automated_hold", reference=str(a.pk), reason=reason)
                    return
    except Exception:
        Asset.objects.filter(pk=a.pk, state="processing").update(
            state="quarantine", approved=False
        )
    # Owner erasure may have raced a running conversion.
    delete_files(a.pk, None, storage)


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


@shared_task(soft_time_limit=20, time_limit=25)
def deliver_public_link(reference, purpose, language):
    from django.core.cache import cache
    from .identity import deliver, public_policy

    if public_policy():
        key = "pending-mail." + reference
        email = cache.get(key)
        if email and cache.delete(key):
            deliver(email, purpose, language)


@shared_task(soft_time_limit=20, time_limit=25)
def deliver_application_mail(event_id):
    from .identity import send_application_notice
    from .models import Event

    event = Event.objects.select_related("application").filter(pk=event_id).first()
    if event:
        send_application_notice(event)
