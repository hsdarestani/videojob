"""Flag clear recruitment-fraud indicators for human review."""

import re
import unicodedata


UPFRONT_PAYMENT = re.compile(
    r"\b(?:"
    r"(?:please |must |required to )?pay (?:an? |the )?(?:upfront |advance )"
    r"(?:application |recruitment |processing |training )?(?:fee|deposit)"
    r"|(?:bewerbungsgebühr|vermittlungskosten|schulungsgebühr) (?:vorab|im voraus) "
    r"(?:zahlen|bezahlen|überweisen)"
    r")\b"
)
GIFT_CARD = re.compile(
    r"\b(?:send|share|submit|schick(?:en)?|sende(?:n)?|übermittel(?:n|e)?)\b"
    r".{0,55}\b(?:gift[ -]?card|gutschein(?:karten)?)[ -]?(?:code|pin)s?\b"
)


def flag(text):
    normalized = " ".join(unicodedata.normalize("NFKC", text).casefold().split())
    # A shared rule code keeps OCR output and raw captions out of the audit log.
    if UPFRONT_PAYMENT.search(normalized) or GIFT_CARD.search(normalized):
        return "recruitment_payment_request"
    return ""


def inspect_video(asset, out, run, *, use_ocr):
    if asset.kind not in ("intro", "job"):
        return ""
    recipe = asset.recipe or {}
    reason = flag(" ".join([recipe.get("caption", ""), *recipe.get("captions", [])]))
    if reason or not use_ocr:
        return reason

    segments = sorted(
        out.glob("720*.ts"), key=lambda path: int(path.stem.removeprefix("720")),
    )
    if not segments:
        raise ValueError("Missing video for content review")
    # Sample four points, including the first and last rendition segments.
    indexes = sorted({i * (len(segments) - 1) // 3 for i in range(4)})
    frame = out.parent / "review.jpg"
    for index in indexes:
        run(
            "ffmpeg", "-v", "error", "-nostdin", "-y", "-protocol_whitelist", "file",
            "-threads", "1", "-f", "mpegts", "-i", str(segments[index]),
            "-map", "0:v:0", "-frames:v", "1", "-threads", "1",
            "-update", "1", str(frame), timeout=10,
        )
        text = run("tesseract", str(frame), "stdout", "-l", "eng+deu", "--psm", "11", timeout=10)
        reason = flag(text.decode("utf-8", errors="replace"))
        if reason:
            return reason
        frame.unlink()
    return ""
