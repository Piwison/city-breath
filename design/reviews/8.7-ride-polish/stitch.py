"""8.7 對照圖。python3 stitch.py <截圖資料夾> [輸出資料夾] [--final]
第一階段：同一個位置 base｜a｜b 並排（compare-*.png；b-*.png 選定後已刪，只留拼好的圖）。
--final（第二階段）：三個位置各一列，由左到右 改之前（8.6）｜a 細軌（Piwi 看過的）｜定案，拼成一張 final-compare.png。"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FINAL = "--final" in sys.argv
ARGV = [a for a in sys.argv[1:] if not a.startswith("--")]
SRC = Path(ARGV[0] if len(ARGV) > 0 else Path(__file__).parent)
OUT = Path(ARGV[1] if len(ARGV) > 1 else Path(__file__).parent)
COLS = [("base", "改之前（8.6）"), ("a", "a 細軌"), ("b", "b 月台")]
POS = {"02": "從頂埔出發", "09": "台北車站往東", "03": "停靠永寧", "overview": "全景（沒搭乘）"}
GAP, HEAD = 24, 96
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"



def final_sheet():
    cols = [("base", "改之前（8.6）"), ("a", "a 細軌（Piwi 看過的）"), ("final", "定案")]
    rows = ["02", "09", "03"]
    grid = [[Image.open(SRC / f"{k}-{pos}.png").convert("RGB") for k, _ in cols] for pos in rows]
    w, h = grid[0][0].size
    row_head = 64
    sheet = Image.new("RGB", (w * 3 + GAP * 4, HEAD + (row_head + h + GAP) * len(rows)), (246, 242, 234))
    d = ImageDraw.Draw(sheet)
    big = ImageFont.truetype(FONT, 40)
    small = ImageFont.truetype(FONT, 32)
    for i, (_, label) in enumerate(cols):
        d.text((GAP + i * (w + GAP) + 8, 18), label, font=big, fill=(27, 32, 51))
    for r, (pos, imgs) in enumerate(zip(rows, grid)):
        y = HEAD + r * (row_head + h + GAP)
        d.text((GAP + 8, y + 12), POS[pos], font=small, fill=(88, 96, 121))
        for i, img in enumerate(imgs):
            sheet.paste(img, (GAP + i * (w + GAP), y + row_head))
    sheet.save(OUT / "final-compare.png", optimize=True)
    print(OUT / "final-compare.png", sheet.size)


if FINAL:
    final_sheet()
    sys.exit(0)

for pos, title in POS.items():
    imgs = [Image.open(SRC / f"{k}-{pos}.png").convert("RGB") for k, _ in COLS]
    w, h = imgs[0].size
    sheet = Image.new("RGB", (w * len(imgs) + GAP * (len(imgs) + 1), h + HEAD + GAP), (246, 242, 234))
    d = ImageDraw.Draw(sheet)
    big = ImageFont.truetype(FONT, 40)
    small = ImageFont.truetype(FONT, 28)
    for i, (img, (_, label)) in enumerate(zip(imgs, COLS)):
        x = GAP + i * (w + GAP)
        sheet.paste(img, (x, HEAD))
        d.text((x + 8, 18), label, font=big, fill=(27, 32, 51))
    d.text((sheet.width - GAP - d.textlength(title, font=small), 28), title, font=small, fill=(88, 96, 121))
    sheet.save(OUT / f"compare-{pos}.png", optimize=True)
    print(OUT / f"compare-{pos}.png", sheet.size)
