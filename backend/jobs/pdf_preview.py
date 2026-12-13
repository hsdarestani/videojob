"""Strict, resource-limited worker subprocess. Never run in the API process."""

import sys
from pathlib import Path

from pypdf import PdfReader
from pypdf.generic import IndirectObject

DISALLOWED = {
    "/OpenAction",
    "/AA",
    "/JS",
    "/JavaScript",
    "/Launch",
    "/AcroForm",
    "/XFA",
    "/RichMedia",
    "/EmbeddedFiles",
    "/EmbeddedFile",
    "/Filespec",
    "/FileAttachment",
    "/GoToR",
    "/GoToE",
    "/SubmitForm",
    "/ImportData",
}


def check_catalog(reader):
    pending = [reader.trailer]
    visited = set()
    while pending:
        obj = pending.pop()
        if isinstance(obj, IndirectObject):
            key = (obj.idnum, obj.generation)
            if key in visited:
                continue
            visited.add(key)
            if len(visited) > 20000:
                raise ValueError()
            pending.append(obj.get_object())
        elif isinstance(obj, dict):
            if DISALLOWED.intersection(obj):
                raise ValueError()
            pending.extend(obj.values())
        elif isinstance(obj, list):
            pending.extend(obj)
        elif isinstance(obj, str) and obj in DISALLOWED:
            raise ValueError()


def preview(path):
    with path.open("rb") as stream:
        if stream.read(5) != b"%PDF-":
            raise ValueError()
        stream.seek(max(0, path.stat().st_size - 1024))
        if not stream.read().rstrip().endswith(b"%%EOF"):
            raise ValueError()
        reader = PdfReader(stream, strict=True)
        if reader.is_encrypted or not 1 <= len(reader.pages) <= 50:
            raise ValueError()
        check_catalog(reader)
        text = ""
        for page in reader.pages:
            content = page.extract_text()
            if len(text) < 20000:
                text += (content + "\n")[: 20000 - len(text)]
        return text.strip()


if __name__ == "__main__":
    sys.stdout.buffer.write(preview(Path(sys.argv[1])).encode("utf-8"))
