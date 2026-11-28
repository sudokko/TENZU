from __future__ import annotations

from io import BytesIO
from pathlib import Path

from pypdf import PdfReader, PdfWriter, Transformation
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

MM = 72 / 25.4
HERE = Path(__file__).resolve().parent
KDP = HERE.parent
SOURCE = KDP / "tenzu-216-interior-b5-106p.pdf"
QR = HERE / "QR_839278.png"
FONT_DIR = KDP.parent / "web" / "scripts" / "kdp" / "fonts"

pdfmetrics.registerFont(TTFont("TenzuSans", str(FONT_DIR / "IBMPlexSansJP-Regular.ttf")))
pdfmetrics.registerFont(TTFont("TenzuMono", str(FONT_DIR / "IBMPlexMono-Regular.ttf")))

QR_SIDE_MM = 14.0
SAFE_MM = 6.4
QR_HEADER_X_MM = 156.0
QR_FOOTER_X_MM = 110.0
QR_HEADER_TOP_MM = SAFE_MM
QR_FOOTER_TOP_MM = 257.0 - SAFE_MM - QR_SIDE_MM


def make_overlays(width_pt: float, height_pt: float, variant: str) -> PdfReader:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(width_pt, height_pt), pageCompression=1)
    side = QR_SIDE_MM * MM
    for _ in range(5):
        if variant == "header":
            qr_x_mm = QR_HEADER_X_MM
            top_mm = QR_HEADER_TOP_MM
            text_x_mm = 125.0
            label_top_mm = 8.8
            url_top_mm = 12.8
        else:
            qr_x_mm = QR_FOOTER_X_MM
            top_mm = QR_FOOTER_TOP_MM
            text_x_mm = 127.0
            label_top_mm = 239.0
            url_top_mm = 243.0

        pdf.drawImage(
            ImageReader(str(QR)),
            qr_x_mm * MM,
            height_pt - (top_mm + QR_SIDE_MM) * MM,
            width=side,
            height=side,
            preserveAspectRatio=True,
            mask="auto",
        )
        pdf.setFillColorRGB(0.08, 0.08, 0.08)
        pdf.setFont("TenzuSans", 7.5)
        pdf.drawString(text_x_mm * MM, height_pt - label_top_mm * MM - 7.5, "WEB版はこちら")
        pdf.setFont("TenzuMono", 7.5)
        pdf.drawString(text_x_mm * MM, height_pt - url_top_mm * MM - 7.5, "tenzu.jp/products")
        pdf.showPage()
    pdf.save()
    buffer.seek(0)
    return PdfReader(buffer)


def build(variant: str, output: Path) -> None:
    source = PdfReader(str(SOURCE))
    writer = PdfWriter()
    if len(source.pages) < 5:
        raise ValueError("The source interior has fewer than five pages")
    first_page = source.pages[0]
    overlays = make_overlays(float(first_page.mediabox.width), float(first_page.mediabox.height), variant)
    for index, original in enumerate(source.pages[:5]):
        composed = writer.add_page(original)
        if variant == "header" and index == 3:
            # The fourth page has a full-width title band; lower that page's existing design
            # slightly so the 14 mm QR unit fits inside the safe top margin.
            composed.add_transformation(Transformation().translate(ty=-5.0 * MM))
        composed.merge_page(overlays.pages[index])
    writer.add_metadata({
        "/Title": f"TENZU KDP promo layout sample - {variant} - pages 1-5",
        "/Subject": "Five-page QR and URL placement sample",
        "/Creator": "TENZU promo sample generator",
    })
    with output.open("wb") as stream:
        writer.write(stream)


build("header", HERE / "tenzu-216-promo-header-pages-001-005.pdf")
build("footer", HERE / "tenzu-216-promo-footer-pages-001-005.pdf")
print("Created two five-page promo samples.")
