from __future__ import annotations

from io import BytesIO
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

MM = 72 / 25.4
HERE = Path(__file__).resolve().parent
KDP = HERE.parent
SOURCE = KDP / "tenzu-216-interior-b5-106p.pdf"
QR = HERE / "QR_839278.png"
FONT = KDP.parent / "web" / "scripts" / "kdp" / "fonts" / "IBMPlexMono-Regular.ttf"
OUTPUT = HERE / "tenzu-216-promo-header-one-line-page-001.pdf"

QR_SIDE_MM = 14.0
QR_X_MM = 156.0
QR_TOP_MM = 6.4
TEXT = "tenzu.jp"
FONT_NAME = "TenzuMono"
FONT_SIZE_PT = 9.0
GAP_MM = 4.0


def make_overlay(width_pt: float, height_pt: float) -> PdfReader:
    pdfmetrics.registerFont(TTFont(FONT_NAME, str(FONT)))
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(width_pt, height_pt), pageCompression=1)

    qr_side_pt = QR_SIDE_MM * MM
    qr_x_pt = QR_X_MM * MM
    qr_y_pt = height_pt - (QR_TOP_MM + QR_SIDE_MM) * MM
    pdf.drawImage(
        ImageReader(str(QR)),
        qr_x_pt,
        qr_y_pt,
        width=qr_side_pt,
        height=qr_side_pt,
        preserveAspectRatio=True,
        mask="auto",
    )

    pdf.setFillColorRGB(0.08, 0.08, 0.08)
    pdf.setFont(FONT_NAME, FONT_SIZE_PT)
    text_width_pt = pdfmetrics.stringWidth(TEXT, FONT_NAME, FONT_SIZE_PT)
    text_x_pt = qr_x_pt - GAP_MM * MM - text_width_pt
    ascent_pt, descent_pt = pdfmetrics.getAscentDescent(FONT_NAME, FONT_SIZE_PT)
    qr_center_from_top_pt = (QR_TOP_MM + QR_SIDE_MM / 2) * MM
    baseline_y_pt = height_pt - qr_center_from_top_pt - (ascent_pt + descent_pt) / 2
    pdf.drawString(text_x_pt, baseline_y_pt, TEXT)

    pdf.showPage()
    pdf.save()
    buffer.seek(0)
    return PdfReader(buffer)


source = PdfReader(str(SOURCE))
if not source.pages:
    raise ValueError("The source interior has no pages")

writer = PdfWriter()
page = writer.add_page(source.pages[0])
overlay = make_overlay(float(page.mediabox.width), float(page.mediabox.height))
page.merge_page(overlay.pages[0])
writer.add_metadata({
    "/Title": "TENZU KDP promo layout sample - header one line - page 1",
    "/Subject": "One-page header sample with TENZU URL and QR code",
    "/Creator": "TENZU promo sample generator",
})
with OUTPUT.open("wb") as stream:
    writer.write(stream)

print(f"Created {OUTPUT}")
