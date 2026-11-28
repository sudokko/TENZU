from __future__ import annotations

import argparse
import base64
import json
import shutil
import subprocess
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter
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
LABEL = "WEB版はこちら"
URL_LABEL = "tenzu.jp"
LABEL_FONT = "TenzuSans"
URL_FONT = "TenzuMono"
LABEL_SIZE_PT = 7.5
URL_SIZE_PT = 9.0
TEXT_GAP_MM = 4.0
TEXT_DPI = 600

NODE_QR_GENERATOR = r"""
const QRCode = require('qrcode');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', async () => {
  try {
    const urls = JSON.parse(input);
    const pngs = await Promise.all(urls.map(url => QRCode.toBuffer(url, {
      type: 'png', width: 640, margin: 4, errorCorrectionLevel: 'M'
    })));
    process.stdout.write(JSON.stringify(pngs.map(png => png.toString('base64'))));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
});
"""


def page_url(base_url: str, page_number: int, campaign: str) -> str:
    parts = urlsplit(base_url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query.update({
        "utm_source": "kdp",
        "utm_medium": "print",
        "utm_campaign": campaign,
        "utm_content": f"page-{page_number:03d}",
    })
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


def generate_qr_images(urls: list[str]) -> list[bytes]:
    node = shutil.which("node")
    if node is None:
        raise RuntimeError("Node.js was not found; install the project's Node.js runtime first")

    result = subprocess.run(
        [node, "-e", NODE_QR_GENERATOR],
        input=json.dumps(urls),
        text=True,
        capture_output=True,
        cwd=WEB_ROOT,
        check=True,
    )
    encoded_pngs = json.loads(result.stdout)
    if len(encoded_pngs) != len(urls):
        raise RuntimeError("QR generator returned a different number of images than URLs")
    return [base64.b64decode(encoded) for encoded in encoded_pngs]


def text_png(text: str, font_path: Path, size_pt: float) -> tuple[bytes, float, float]:
    px_per_point = TEXT_DPI / 72
    font = ImageFont.truetype(str(font_path), round(size_pt * px_per_point))
    bounds = font.getbbox(text)
    padding_px = 3
    image = Image.new(
        "RGBA",
        (bounds[2] - bounds[0] + padding_px * 2, bounds[3] - bounds[1] + padding_px * 2),
        (255, 255, 255, 0),
    )
    draw = ImageDraw.Draw(image)
    draw.text((padding_px - bounds[0], padding_px - bounds[1]), text, font=font, fill=(20, 20, 20, 255))
    png = BytesIO()
    image.save(png, format="PNG", dpi=(TEXT_DPI, TEXT_DPI))
    return png.getvalue(), image.width / px_per_point, image.height / px_per_point


def compose_header(
    qr_png: bytes,
    label_image: tuple[bytes, float, float],
    url_image: tuple[bytes, float, float],
) -> tuple[bytes, float, float]:
    label_png, label_width, label_height = label_image
    url_png, url_width, url_height = url_image
    px_per_point = TEXT_DPI / 72
    qr_side_px = round(QR_SIDE_MM * MM * px_per_point)
    text_width_px = round(max(label_width, url_width) * px_per_point)
    gap_px = round(TEXT_GAP_MM * MM * px_per_point)
    header = Image.new("RGB", (text_width_px + gap_px + qr_side_px, qr_side_px), (255, 255, 255))

    qr = Image.open(BytesIO(qr_png)).convert("RGB")
    qr = qr.resize((qr_side_px, qr_side_px), Image.Resampling.NEAREST)
    qr_x_px = text_width_px + gap_px
    header.paste(qr, (qr_x_px, 0))

    label = Image.open(BytesIO(label_png)).convert("RGBA")
    url = Image.open(BytesIO(url_png)).convert("RGBA")
    qr_center_px = qr_side_px / 2
    label_center_px = qr_center_px - 2.3 * TEXT_DPI / 25.4
    url_center_px = qr_center_px + 2.8 * TEXT_DPI / 25.4
    header.paste(label, (0, round(label_center_px - label.height / 2)), label.getchannel("A"))
    header.paste(url, (0, round(url_center_px - url.height / 2)), url.getchannel("A"))

    png = BytesIO()
    header.save(png, format="PNG", dpi=(TEXT_DPI, TEXT_DPI))
    return png.getvalue(), header.width / px_per_point, header.height / px_per_point


def make_overlay(width_pt: float, height_pt: float, header_image: tuple[bytes, float, float]) -> PdfReader:
    header_png, header_width_pt, header_height_pt = header_image
    qr_right_pt = (QR_X_MM + QR_SIDE_MM) * MM
    header_x_pt = qr_right_pt - header_width_pt
    header_y_pt = height_pt - (QR_TOP_MM + QR_SIDE_MM) * MM
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(width_pt, height_pt), pageCompression=1)
    pdf.drawInlineImage(
        Image.open(BytesIO(header_png)),
        header_x_pt,
        header_y_pt,
        width=header_width_pt,
        height=header_height_pt,
    )
    pdf.showPage()
    pdf.save()
    buffer.seek(0)
    return PdfReader(buffer)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Create a KDP PDF sample with a different GA4-tagged QR code on each page."
    )
    parser.add_argument("--start-page", type=int, default=1, help="First one-based PDF page (default: 1)")
    parser.add_argument("--page-count", type=int, default=3, help="Number of pages to include (default: 3)")
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Output PDF path",
    )
    parser.add_argument("--base-url", default=BASE_URL, help="Destination URL before UTM parameters")
    parser.add_argument("--campaign", default=CAMPAIGN, help="GA4 utm_campaign value")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if args.start_page < 1 or args.page_count < 1:
        raise ValueError("--start-page and --page-count must both be at least 1")

    source = PdfReader(str(SOURCE))
    first_index = args.start_page - 1
    last_index = first_index + args.page_count
    if last_index > len(source.pages):
        raise ValueError(f"Requested page {last_index}, but the source has only {len(source.pages)} pages")

    page_numbers = list(range(args.start_page, args.start_page + args.page_count))
    urls = [page_url(args.base_url, number, args.campaign) for number in page_numbers]
    qr_images = generate_qr_images(urls)

    label_image = text_png(LABEL, FONT_DIR / "IBMPlexSansJP-Regular.ttf", LABEL_SIZE_PT)
    url_image = text_png(URL_LABEL, FONT_DIR / "IBMPlexMono-Regular.ttf", URL_SIZE_PT)
    header_images = [compose_header(qr, label_image, url_image) for qr in qr_images]

    writer = PdfWriter()
    overlay_readers = []
    for source_index, (number, url, header_image) in zip(range(first_index, last_index), zip(page_numbers, urls, header_images)):
        page = writer.add_page(source.pages[source_index])
        overlay = make_overlay(float(page.mediabox.width), float(page.mediabox.height), header_image)
        overlay_readers.append(overlay)
        page.merge_page(overlay.pages[0])
        print(f"PDF page {number}: {url}")

    writer.add_metadata({
        "/Title": f"TENZU KDP promo layout sample - header with page-specific GA4 QR - pages {args.start_page}-{page_numbers[-1]}",
        "/Subject": "Header sample with page-specific GA4 UTM QR codes",
        "/Creator": "TENZU promo sample generator",
    })
    output = args.output or HERE / f"tenzu-216-promo-header-utm-pages-{args.start_page:03d}-{page_numbers[-1]:03d}.pdf"
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("wb") as stream:
        writer.write(stream)
    print(f"Created {output}")


if __name__ == "__main__":
    main()
