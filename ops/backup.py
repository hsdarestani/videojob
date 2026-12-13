"""Private, paired VideoJob staging backups. Only ciphertext reaches the spool."""

import fcntl
import hashlib
import json
import os
import re
import resource
import shutil
import stat
import subprocess
import tarfile
import tempfile
from datetime import datetime, timezone
from pathlib import Path

MIB = 1024**2
FLOOR = 30 * 1024 * MIB
DB = "videojob-staging"
MEDIA = "videojob-staging-media"
HLS = re.compile(
    r"(?:index|360|720)\.m3u8|(?:360|720)\d+\.ts|thumbnail\.jpg|preview\.txt"
)
SOURCE = re.compile(r"incoming/[A-Za-z0-9._-]{1,128}")


def manifest(path):
    with path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    entry = {"filename": path.name, "size": path.stat().st_size, "sha256": digest}
    return {**entry, "parts": [entry]}


def private_spool(directory):
    st = directory.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
        raise PermissionError("Private spool required")


def add_file(archive, directory, name, key):
    # Reject links even if a writer swaps objects during capture.
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
    with os.fdopen(fd, "rb") as src:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
            raise ValueError("Unsafe object")
        item = tarfile.TarInfo(key)
        item.size = before.st_size
        item.mode = 0o600
        archive.addfile(item, src)
        if os.fstat(fd).st_ctime_ns != before.st_ctime_ns:
            raise ValueError("Concurrent media update")


def media_stream(out, media, rows):
    flags = os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW
    root = os.open(media, flags)
    try:
        with tarfile.open(fileobj=out, mode="w|", format=tarfile.USTAR_FORMAT) as tar:
            for pk, kind, source, state in rows:
                if state != "ready":
                    raise ValueError("Require settled, scanned assets")
                if source:
                    if not SOURCE.fullmatch(source):
                        raise ValueError("Unexpected source")
                    incoming = os.open("incoming", flags, dir_fd=root)
                    try:
                        add_file(tar, incoming, source.split("/")[1], source)
                    finally:
                        os.close(incoming)
                elif kind not in ("job", "intro"):
                    raise ValueError("Missing document")
                try:
                    hls = os.open("hls", flags, dir_fd=root)
                    try:
                        folder = os.open(str(pk), flags, dir_fd=hls)
                    finally:
                        os.close(hls)
                except FileNotFoundError:
                    if kind in ("job", "intro"):
                        raise
                    continue
                try:
                    names = set(os.listdir(folder))
                    if (
                        kind in ("job", "intro")
                        and not {"index.m3u8", "360.m3u8", "720.m3u8"} <= names
                    ):
                        raise ValueError("Missing video playlist")
                    for name in sorted(names):
                        if not HLS.fullmatch(name):
                            raise ValueError("Unexpected derivative")
                        add_file(tar, folder, name, f"hls/{pk}/{name}")
                finally:
                    os.close(folder)
    finally:
        os.close(root)


def encrypt(target, recipient, write, cap):
    def limit():
        resource.setrlimit(resource.RLIMIT_FSIZE, (cap, cap))

    with target.open("xb") as dst, subprocess.Popen(
        ["age", "-r", recipient],
        stdout=dst,
        stdin=subprocess.PIPE,
        env={"PATH": os.environ["PATH"]},
        preexec_fn=limit,
    ) as age:
        with age.stdin as stream:
            write(stream)
        if age.wait(timeout=60) != 0:
            raise RuntimeError("Encryption failed")
        os.fsync(dst.fileno())
    with target.open("rb") as encrypted:
        if not encrypted.read(64).startswith(
            b"age-encryption.org/v1\n-> mlkem768x25519 "
        ):
            raise ValueError("Expected hybrid encryption")


def capture(directory, recipient, media, cap, free_floor=FLOOR):
    """Use one exported read-only snapshot for database and object selection."""
    import psycopg

    private_spool(directory)
    if (
        os.environ.get("PGDATABASE") != "videojob"
        or os.environ.get("PGUSER") != "vj_backup"
    ):
        raise ValueError("Unexpected source")
    if not re.fullmatch(r"age1pq1[a-z0-9]{1952}", recipient):
        raise ValueError("A single hybrid recipient is required")
    if cap < MIB or cap > 1024 * MIB:
        raise ValueError("Invalid archive ceiling")
    with (directory / ".capture.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if shutil.disk_usage(directory).free < free_floor + 2 * cap:
            raise OSError("Insufficient reserve")
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        with tempfile.TemporaryDirectory(dir=directory) as work:
            archives = [
                Path(work) / f"{target}_{timestamp}.dump.age" for target in (DB, MEDIA)
            ]
            with psycopg.connect(connect_timeout=10) as conn:
                conn.execute(
                    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
                )
                snapshot = conn.execute(
                    "SELECT pg_export_snapshot() FROM pg_roles WHERE rolname=current_user "
                    "AND current_user='vj_backup' AND current_database()='videojob' "
                    "AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole"
                ).fetchone()
                if not snapshot:
                    raise PermissionError("Require restricted PostgreSQL reader")

                def dump(out):
                    subprocess.run(
                        [
                            "pg_dump",
                            "-Fc",
                            "--schema=vj",
                            "--no-owner",
                            "--no-privileges",
                            "--no-password",
                            "--lock-wait-timeout=5s",
                            "--snapshot=" + snapshot[0],
                        ],
                        stdout=out,
                        timeout=600,
                        check=True,
                    )

                encrypt(archives[0], recipient, dump, cap)
                with conn.cursor(name="objects") as rows:
                    rows.execute(
                        "SELECT id, kind, file, state FROM vj.jobs_asset ORDER BY id"
                    )
                    encrypt(
                        archives[1],
                        recipient,
                        lambda out: media_stream(out, media, rows),
                        cap,
                    )
            for path in archives:
                info = path.with_suffix(".age.json")
                with info.open("x") as f:
                    json.dump(manifest(path), f)
                    f.flush()
                    os.fsync(f.fileno())
                info.rename(directory / info.name)
            # Publish database last. Delivery checks both members before sending.
            for path in reversed(archives):
                path.rename(directory / path.name)
            fd = os.open(directory, os.O_DIRECTORY | os.O_RDONLY)
            try:
                os.fsync(fd)
            finally:
                os.close(fd)
            return tuple(directory / path.name for path in archives)


if __name__ == "__main__":
    os.umask(0o077)
    capture(
        Path(os.environ["VIDEOJOB_SPOOL"]),
        os.environ["AGE_RECIPIENT"],
        Path(os.environ["VIDEOJOB_MEDIA"]),
        int(os.environ["VIDEOJOB_MAX_MIB"]) * MIB,
    )
