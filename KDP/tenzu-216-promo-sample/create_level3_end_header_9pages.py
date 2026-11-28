from __future__ import annotations

import argparse
import base64
import json
import shutil
import subprocess
from io import BytesIO
from pathlib import Path
from urllib.parse import urlencode

from reportlab.lib.utils import ImageReader
from pypdf import PdfReader, PdfWriter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

MM = 72 / 25.4
HERE = Path(__file__).resolve().parent
KDP = HERE.parent
WEB_ROOT = KDP.parent / "web"
SOURCE = KDP / "tenzu-216-interior-b5-106p.pdf"
FONT_DIR = WEB_ROOT / "scripts" / "kdp" / "fonts"
PRODUCT_BASE_URL = "https://tenzu.jp/products"
CAMPAIGN = "kdp-book-promo"

QR_SIDE_MM = 20.0
QR_X_MM = 148.0
QR_TOP_MM = 6.4
TEXT_GAP_MM = 4.0

# (PDF/printed page number, GA4 content value, published Level 4 Vol.1 SKU)
LV3_END_PAGES = (
    (16, "mosha", "copy-lv4-vol1"),
    (25, "kake-hokan", "fill-lv4-vol1"),
    (34, "kagami", "mirror-lv4-vol1"),
    (43, "idou", "translate-lv4-vol1"),
    (52, "kaiten", "rotate-lv4-vol1"),
    (61, "kasane", "overlay-lv4-vol1"),
    (70, "bunkai", "decompose-lv4-vol1"),
    (79, "ori-kasane", "fold-lv4-vol1"),
    (92, "rittai-mosha", "solid-lv4-vol1"),
)

NODE_QR_GENERATOR = r"""
const QRCode = require('qrcode');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', async () => {
  try {
    const urls = JSON.parse(input);
    const pngs = await Promise.all(urls.map(url => QRCode.toBuffer(url, {
      type: 'png', width: 1200, margin: 4, errorCorrectionLevel: 'M'
    })));
    process.stdout.write(JSON.stringify(pngs.map(png => png.toString('base64'))));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
});
"""


def page_url(content: str, sku: str) -> str:
    query = urlencode(
        {
            "utm_source": "kdp",
            "utm_medium": "print",
            "utm_campaign": CAMPAIGN,
            "utm_content": content,
        }
    )
    return f"{PRODUCT_BASE_URL}/{sku}?{query}"


def generate_qr_images(urls: list[str]) -> list[bytes]:
    node = shutil.which("node")
    if node is None:
        raise RuntimeError("Node.js was not found")
    result = subprocess.run(
        [node, "-e", NODE_QR_GENERATOR],
        input=json.dumps(urls),
        text=True,
        capture_output=True,
        cwd=WEB_ROOT,
        check=True,
    )
    encoded = json.loads(result.stdout)
    if len(encoded) != len(urls):
        raise RuntimeError("QR generator returned a different number of images than URLs")
    return [base64.b64decode(image) for image in encoded]


def make_overlay(width: float, height: float, qr_png: bytes) -> PdfReader:
    if "TenzuSans" not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont("TenzuSans", str(FONT_DIR / "IBMPlexSansJP-Regular.ttf")))
        pdfmetrics.registerFont(TTFont("TenzuMono", str(FONT_DIR / "IBMPlexMono-Regular.ttf")))

    lines = (
        ("もっと難しい問題を", "TenzuSans", 7.5),
        ("希望する場合はこちら", "TenzuSans", 7.5),
        ("tenzu.jp", "TenzuMono", 9.0),
    )
    qr_side = QR_SIDE_MM * MM
    qr_x = QR_X_MM * MM
    qr_y = height - (QR_TOP_MM + QR_SIDE_MM) * MM

    text_width = max(pdfmetrics.stringWidth(text, font, size) for text, font, size in lines)
    text_left = qr_x - TEXT_GAP_MM * MM - text_width
    center_y = qr_y + qr_side / 2
    baselines = (center_y + 14, center_y, center_y - 14)

    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(width, height), pageCompression=1)
    pdf.drawImage(
        ImageReader(BytesIO(qr_png)),
        qr_x,
        qr_y,
        width=qr_side,
        height=qr_side,
        mask="auto",
    )
    pdf.setFillColorRGB(25 / 255, 25 / 255, 25 / 255)
    for (text, font, size), baseline in zip(lines, baselines):
        pdf.setFont(font, size)
        pdf.drawString(text_left, baseline, text)
    pdf.showPage()
    pdf.save()
    buffer.seek(0)
    return PdfReader(buffer)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Add task-specific GA4 QR codes linking to published Level 4 pages on the Level 3 completion pages."
    )
    parser.add_argument("--output", type=Path, default=None, help="Output PDF path")
    parser.add_argument(
        "--full-book",
        action="store_true",
        help="Write all source pages and apply the QR treatment to the nine Level 3 completion pages",
    )
    args = parser.parse_args()

    source = PdfReader(str(SOURCE))
    urls = [page_url(content, sku) for _, content, sku in LV3_END_PAGES]
    qr_images = generate_qr_images(urls)

    writer = PdfWriter()
    overlay_readers = []
    overlays_by_index = {}
    for (page_number, content, sku), url, qr_png in zip(LV3_END_PAGES, urls, qr_images):
        page_index = page_number - 1
        if page_index >= len(source.pages):
            raise ValueError(f"Source PDF does not contain page {page_number}")
        page = source.pages[page_index]
        overlay = make_overlay(float(page.mediabox.width), float(page.mediabox.height), qr_png)
        overlay_readers.append(overlay)
        overlays_by_index[page_index] = overlay.pages[0]
        print(f"PDF page {page_number} -> {sku}: {url}")

    if args.full_book:
        for page_index, page in enumerate(source.pages):
            if page_index in overlays_by_index:
                page.merge_page(overlays_by_index[page_index])
            writer.add_page(page)
    else:
        for page_number, _, _ in LV3_END_PAGES:
            page_index = page_number - 1
            page = source.pages[page_index]
            page.merge_page(overlays_by_index[page_index])
            writer.add_page(page)

    writer.add_metadata(
        {
            "/Title": (
                "TENZU KDP paperback - Level 3 completion QR codes"
                if args.full_book
                else "TENZU KDP Level 3 end pages - Level 4 links"
            ),
            "/Subject": (
                "106-page manuscript with task-specific GA4 QR codes on nine Level 3 completion pages"
                if args.full_book
                else "Nine Level 3 end pages with task-specific GA4 QR codes"
            ),
            "/Creator": "TENZU promo sample generator",
        }
    )
    default_output = (
        HERE / "tenzu-216-interior-b5-106p-level3-qr.pdf"
        if args.full_book
        else HERE / "tenzu-216-promo-level3-end-header-pages-9.pdf"
    )
    output = args.output or default_output
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("wb") as stream:
        writer.write(stream)
    print(f"Created {output}")


if __name__ == "__main__":
    main()
