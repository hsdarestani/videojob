"""Run only with an ephemeral synthetic PostgreSQL cluster."""

import os, subprocess, tempfile, hashlib
from pathlib import Path
import pyrage
from backup import manifest


def run(*args, **kw):
    return subprocess.run(args, capture_output=True, check=True, **kw).stdout


if (
    os.getenv("VJ_SYNTHETIC_DRILL") != "1"
    or os.getenv("PGHOST") != "127.0.0.1"
    or os.getenv("PGDATABASE") != "videojob"
):
    raise SystemExit("Local synthetic database required")
with tempfile.TemporaryDirectory() as d:
    key = pyrage.x25519.Identity.generate()
    src = run("pg_dump", "-Fc", "--schema=vj", "--no-owner", "--no-privileges")
    f = Path(d) / "videojob-staging_20261213T120000000000Z.dump.age"
    f.write_bytes(pyrage.encrypt(src, [key.to_public()]))
    doc = manifest(f)
    ciphertext = f.read_bytes()
    if hashlib.sha256(ciphertext).hexdigest() != doc["sha256"]:
        raise RuntimeError("Archive corrupted")
    restored = pyrage.decrypt(ciphertext, [key])
    run("createdb", "vj_rehearsal")
    run(
        "pg_restore",
        "--exit-on-error",
        "--no-owner",
        "--no-privileges",
        "-d",
        "vj_rehearsal",
        input=restored,
    )
    sql = "select count(*) from vj.jobs_job j join vj.jobs_company c on j.company_id=c.id where c.approved"
    for db in ["videojob", "vj_rehearsal"]:
        if run("psql", "-X", "-At", db, "-c", sql).strip() != b"3":
            raise RuntimeError("Missing synthetic vacancies")
    print("AGE_ROUNDTRIP_OK POSTGRES_RESTORE_OK VERIFIED_JOB_ROWS=3")
