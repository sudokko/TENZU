from __future__ import annotations

import argparse
import base64
import json
import shutil
import subprocess
from io import BytesIO
from pathlib import Path
from urllib.parse import urlencode

from pypdf import PdfReader, PdfWriter
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

MM = 72 / 25.4
HERE = Path(__file__).resolve().parent
KDP = HERE.parent
WEB_ROOT = KDP.parent / "web"
SOURCE = KDP / "tenzu-216-interior-b5-106p.pdf"
FONT_DIR = WEB_ROOT / "scripts" / "kdp" / "fonts"
BASE_URL = "https://tenzu.jp/products"
CAMPAIGN = "kdp-book-promo"
QR_SIDE_MM = 20.0
QR_X_MM = 148.0
QR_TOP_MM = 6.4
TEXT_GAP_MM = 4.0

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


def page_url(page_number: int) -> str:
    query = urlencode(
        {
            "utm_source": "kdp",
            "utm_medium": "print",
            "utm_campaign": CAMPAIGN,
            "utm_content": f"page-{page_number:03d}",
        }
    )
    return f"{BASE_URL}?{query}"


def generate_qr(url: str) -> bytes:
    node = shutil.which("node")
    if node is None:
        raise RuntimeError("Node.js was not found")
    result = subprocess.run(
        [node, "-e", NODE_QR_GENERATOR],
        input=json.dumps([url]),
        text=True,
        capture_output=True,
        cwd=WEB_ROOT,
        check=True,
    )
    encoded = json.loads(result.stdout)
    if len(encoded) != 1:
        raise RuntimeError("QR generator did not return exactly one image")
    return base64.b64decode(encoded[0])


def make_overlay(width: float, height: float, qr_png: bytes) -> PdfReader:
    pdfmetrics.registerFont(TTFont("TenzuSans", str(FONT_DIR / "IBMPlexSansJP-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("TenzuMono", str(FONT_DIR / "IBMPlexMono-Regular.ttf")))

    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(width, height), pageCompression=1)
    lines = [
        ("もっと難しい問題を", "TenzuSans", 7.5),
        ("希望する場合はこちら", "TenzuSans", 7.5),
        ("tenzu.jp", "TenzuMono", 9.0),
    ]
    qr_side = QR_SIDE_MM * MM
    qr_x = QR_X_MM * MM
    qr_y = height - (QR_TOP_MM + QR_SIDE_MM) * MM
    pdf.drawImage(
        ImageReader(BytesIO(qr_png)),
        qr_x,
        qr_y,
        width=qr_side,
        height=qr_side,
        mask="auto",
    )

    text_width = max(pdfmetrics.stringWidth(text, font, size) for text, font, size in lines)
    text_left = qr_x - TEXT_GAP_MM * MM - text_width
    center_y = qr_y + qr_side / 2
    baselines = (center_y + 14, center_y, center_y - 14)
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
        description="Add a page-specific GA4 QR and a Level 3 completion CTA to one KDP page."
    )
    parser.add_argument("--page-number", type=int, default=16, help="One-based source/printed page number")
    parser.add_argument("--output", type=Path, default=None, help="Output PDF path")
    args = parser.parse_args()
    if args.page_number < 1:
        raise ValueError("--page-number must be at least 1")

    source = PdfReader(str(SOURCE))
    index = args.page_number - 1
    if index >= len(source.pages):
        raise ValueError(f"Requested page {args.page_number}, but the source has only {len(source.pages)} pages")

    url = page_url(args.page_number)
    qr_png = generate_qr(url)
    page = source.pages[index]
    overlay = make_overlay(float(page.mediabox.width), float(page.mediabox.height), qr_png)
    page.merge_page(overlay.pages[0])

    writer = PdfWriter()
    writer.add_page(page)
    writer.add_metadata(
        {
            "/Title": f"TENZU KDP Level 3 end header sample - page {args.page_number:03d}",
            "/Subject": "Top-right header with page-specific GA4 QR code",
            "/Creator": "TENZU promo sample generator",
        }
    )
    output = args.output or HERE / f"tenzu-216-promo-level3-end-header-page-{args.page_number:03d}.pdf"
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("wb") as stream:
        writer.write(stream)
    print(f"PDF page {args.page_number}: {url}")
    print(f"Created {output}")


if __name__ == "__main__":
    main()
