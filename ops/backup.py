"""Smarbiz-compatible encrypted capture. Supply PG* for a restricted reader.
Run alongside the DB, with an owner-controlled age recipient and private spool.
"""

import hashlib, json, os, subprocess
from datetime import datetime, timezone
from pathlib import Path


def manifest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    entry = {
        "filename": path.name,
        "size": path.stat().st_size,
        "sha256": h.hexdigest(),
    }
    return {**entry, "parts": [entry]}


def capture(directory, recipient):
    if os.environ.get("PGDATABASE") != "videojob":
        raise ValueError("Unexpected source")
    if directory.stat().st_mode & 0o077:
        raise PermissionError("Private directory required")
    name = datetime.now(timezone.utc).strftime(
        "videojob-staging_%Y%m%dT%H%M%S%fZ.dump.age"
    )
    target = directory / name
    with target.open("xb") as dst:
        with subprocess.Popen(
            [
                "pg_dump",
                "-Fc",
                "--schema=vj",
                "--no-owner",
                "--no-privileges",
                "--no-password",
            ],
            stdout=subprocess.PIPE,
        ) as pg:
            try:
                subprocess.run(
                    ["age", "-r", recipient], stdin=pg.stdout, stdout=dst, check=True
                )
            finally:
                pg.stdout.close()
            if pg.wait() != 0:
                raise RuntimeError("Capture failed")
    data = manifest(target)
    pending = target.with_suffix(".pending")
    pending.write_text(json.dumps(data))
    pending.rename(directory / (name + ".json"))
    return target


if __name__ == "__main__":
    os.umask(0o077)
    capture(Path(os.environ["VIDEOJOB_SPOOL"]), os.environ["AGE_RECIPIENT"])
