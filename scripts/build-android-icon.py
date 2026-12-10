"""把 Logo 插畫做成 Android 啟動圖示（需要 Pillow）。

輸出到 android/app/src/main/res/：
- mipmap-*/ic_launcher.png             舊版圖示（Android 7）：奶油色圓角底 + Logo
- mipmap-*/ic_launcher_foreground.png  自適應圖示前景（Android 8+）：Logo 放在 66dp 安全區內

用法：python scripts/build-android-icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "art-source" / "cat cafe logo.png"
RES = ROOT / "android" / "app" / "src" / "main" / "res"
CREAM = (255, 248, 236, 255)  # global.css 的 --cream
LINE = (92, 64, 51, 255)  # global.css 的 --line

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def load_logo() -> Image.Image:
    logo = Image.open(SRC).convert("RGBA")
    return logo.crop(logo.getbbox())


def fit(logo: Image.Image, box: int) -> Image.Image:
    scale = box / max(logo.size)
    size = (max(1, round(logo.width * scale)), max(1, round(logo.height * scale)))
    return logo.resize(size, Image.LANCZOS)


def paste_center(canvas: Image.Image, img: Image.Image) -> None:
    x = (canvas.width - img.width) // 2
    y = (canvas.height - img.height) // 2
    canvas.alpha_composite(img, (x, y))


def legacy_icon(logo: Image.Image, size: int) -> Image.Image:
    # 先畫 4 倍大再縮小，圓角邊緣比較平滑
    big = size * 4
    canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    pad = big * 0.04
    draw.rounded_rectangle(
        (pad, pad, big - pad, big - pad), radius=big * 0.22, fill=CREAM, outline=LINE, width=round(big * 0.035)
    )
    paste_center(canvas, fit(logo, round(big * 0.72)))
    return canvas.resize((size, size), Image.LANCZOS)


def foreground(logo: Image.Image, size: int) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    # 108dp 畫布中只有中間 66dp 一定看得到；Logo 放 62dp 留一點邊
    paste_center(canvas, fit(logo, round(size * 62 / 108)))
    return canvas


def main() -> None:
    logo = load_logo()
    for name, d in DENSITIES.items():
        out = RES / f"mipmap-{name}"
        out.mkdir(parents=True, exist_ok=True)
        legacy_icon(logo, round(48 * d)).save(out / "ic_launcher.png", optimize=True)
        foreground(logo, round(108 * d)).save(out / "ic_launcher_foreground.png", optimize=True)
        print(f"mipmap-{name}: {round(48 * d)}px / {round(108 * d)}px")


if __name__ == "__main__":
    main()
