"""Render the authorized, version-specific terms as a private PDF copy."""

from functools import lru_cache
from io import BytesIO
from pathlib import Path

from pypdf import PdfWriter
from reportlab import __file__ as reportlab_path
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Preformatted, SimpleDocTemplate


@lru_cache(maxsize=1)
def _font():
    path = Path("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf")
    if not path.is_file():
        path = Path(reportlab_path).with_name("fonts") / "Vera.ttf"
    pdfmetrics.registerFont(TTFont("VideoJobAgreementText", str(path)))
    return "VideoJobAgreementText"


def render(agreement):
    font = _font()
    paper = BytesIO()
    template = SimpleDocTemplate(
        paper, pagesize=A4, title="VideoJob · Vertragskopie / Agreement copy",
        leftMargin=48, rightMargin=48, topMargin=48, bottomMargin=48,
    )
    heading = ParagraphStyle("heading", fontName=font, fontSize=15, leading=20)
    body = ParagraphStyle("body", fontName=font, fontSize=9, leading=14)
    title = (
        "Vertragskopie / Agreement copy"
        if agreement.delivered
        else "Vertragsentwurf / Draft agreement"
    )
    width = max(pdfmetrics.stringWidth(c, font, 9) for c in set(agreement.terms) | {"W"})
    line_length = int((template.width - 14) / width)
    template.build([
        Preformatted(title, heading),
        Preformatted(f"VideoJob · {agreement.reference}\nSHA-256: {agreement.digest}\n", body),
        Preformatted(agreement.terms.expandtabs(4), body, maxLineLength=line_length),
    ])
    writer = PdfWriter(clone_from=paper)
    writer.add_attachment("terms-utf8.txt", agreement.terms.encode("utf-8"))
    pdf = BytesIO()
    writer.write(pdf)
    return pdf.getvalue()
