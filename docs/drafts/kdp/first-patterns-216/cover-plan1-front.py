"""表表紙（cover-plan1-front-source.webp・1536×1024）を直す。
2枚のカードの図形を収録問題で描き直し、キャッチ行の誤字（「ここの一冊」）を前の生成画像の正しい行で置き換え、
プリンターの紙の家に抜けていた上の2点を足す。帯そのものは生成画像のまま使う。
座標はすべて元画像の px。K 倍で書き出すと、元画像は拡大し、描き直す部分は K 倍の解像度で描く。
出力は表表紙の範囲＋右の塗り足し（仕上がり B5 の縦横比に合わせて左を切り、右端は元画像の続きを塗り足しに使う）。
使い方: python cover-plan1-front.py <src> <cover-plan1-v2-source.webp> <published_dir> <out.png> [K]"""
import json, math, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC, LINE_SRC, PUB, OUT = sys.argv[1:5]
K = int(sys.argv[5]) if len(sys.argv) > 5 else 1
SS = max(5, 2 * K)
FONT = "C:/Windows/Fonts/NotoSansJP-VF.ttf"
CARD = (254, 254, 252)
BG = (254, 254, 253)
INK = (20, 20, 20)
RED = (238, 72, 84)
BLUE = (30, 150, 225)
GREEN = (32, 170, 80)
WINDOW = (798, 0, 1536, 1024)  # 798〜1523 が仕上がり（725×1024＝B5 と同じ縦横比）、1523〜1536 が右の塗り足し（3.2mm）


def font(px, w=700):
    f = ImageFont.truetype(FONT, round(px))
    f.set_variation_by_axes([w])
    return f


def problem(sku, rank):
    """本と同じ D 昇順（同点は元の順）で rank 番目（1始まり）の問題。"""
    ps = json.load(open(f"{PUB}/{sku}.json", encoding="utf-8"))["problems"]
    p = sorted(enumerate(ps), key=lambda t: (t[1]["difficulty"]["value"], t[0]))[rank - 1][1]
    gap = {tuple(map(tuple, e)) for e in (p.get("answer") or {}).get("edges", [])}
    edges = [tuple(map(tuple, e)) for e in p["edges"]]
    return p["grid"]["n"], [e for e in edges if e not in gap], [e for e in edges if e in gap]


def dashed(d, a, b, color, w, on=2.6, off=2.0):
    L = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    t = 0
    while t < L:
        e = min(t + on * w, L)
        d.line([(a[0] + ux * t, a[1] + uy * t), (a[0] + ux * e, a[1] + uy * e)], fill=color, width=round(w))
        t = e + off * w


def draw_problem(d, ox, oy, span, n, solid, gap, color, gap_color, dot_r, line_w):
    p = span / (n - 1)
    pt = lambda q: (ox + q[0] * p, oy + q[1] * p)
    for a, b in solid:
        d.line([pt(a), pt(b)], fill=color, width=round(line_w))
    for q in {q for e in solid for q in e}:
        x, y = pt(q); r = line_w / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=color)
    for a, b in gap:
        dashed(d, pt(a), pt(b), gap_color, line_w)
    for r in range(n):
        for c in range(n):
            x, y = pt((c, r))
            d.ellipse([x - dot_r, y - dot_r, x + dot_r, y + dot_r], fill=INK)


def big(img):
    if K == 1:
        return img
    img = img.resize((img.width * K, img.height * K), Image.LANCZOS)
    return img.filter(ImageFilter.UnsharpMask(radius=1.0 * K, percent=70, threshold=2))


im = big(Image.open(SRC).convert("RGB"))

# ---- キャッチ行：「ここの一冊」→ 前の生成画像の「この一冊」の行を移す ----
line = big(Image.open(LINE_SRC).convert("RGB").crop((893, 110, 1414, 162)))
ImageDraw.Draw(im).rectangle([870 * K, 106 * K, 1402 * K, 162 * K], fill=BG)
im.paste(line, (885 * K, 107 * K))

# ---- 2枚のカード：中を消して収録問題を描く ----
cards = [  # 4隅（実測）・角度・問題・図の幅・点・線
    ([(890, 615), (1090, 585), (1120, 790), (920, 815)], 8.5, ("fill-lv2-vol1", 8), 118, 5.5, 5.1),
    ([(1165, 585), (1380, 615), (1365, 825), (1135, 795)], -7.9, ("copy-lv4-vol2", 3), 134, 4.1, 4.5),
]
for quad, ang, src, span, dot_r, line_w in cards:
    cx = sum(q[0] for q in quad) / 4; cy = sum(q[1] for q in quad) / 4
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).polygon([((cx + (x - cx) * 0.92) * K, (cy + (y - cy) * 0.92) * K) for x, y in quad], fill=255)
    ImageDraw.Draw(mask).rectangle([1388 * K, 0, im.width, im.height], fill=0)  # 右のカードの横の鉛筆を残す
    im.paste(CARD, mask=mask)
    n, solid, gap = problem(*src)
    color = RED if gap else GREEN
    size = span + 30
    tile = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
    off = 15 * SS
    draw_problem(ImageDraw.Draw(tile), off, off, span * SS, n, solid, gap, color, BLUE, dot_r * SS, line_w * SS)
    tile = tile.rotate(ang, resample=Image.BICUBIC, expand=True)
    w = round(tile.size[0] / SS * K)
    tile = tile.resize((w, w), Image.LANCZOS)
    im.paste(tile.convert("RGB"), (round(cx * K) - w // 2, round(cy * K) - w // 2), tile)

# ---- プリンターの紙の家：3×3 の上の角の2点が抜けているので足す（紙は手前に広がる台形） ----
d = ImageDraw.Draw(im)
for x, y in ((876.3, 901.7), (913.7, 901.7)):
    r = 3.0 * K
    d.ellipse([x * K - r, y * K - r, x * K + r, y * K + r], fill=INK)

wx0, wy0, wx1, wy1 = WINDOW
im.crop((wx0 * K, wy0 * K, wx1 * K, wy1 * K)).save(OUT)
