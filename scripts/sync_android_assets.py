import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "android/app/src/main/assets/www"

ITEMS = [
    "index.html",
    "manifest.webmanifest",
    "css",
    "js",
    "data",
    "assets",
]


def sync():
    if TARGET.exists():
        shutil.rmtree(TARGET)
    TARGET.mkdir(parents=True, exist_ok=True)

    count = 0
    total_bytes = 0
    for rel in ITEMS:
        src = ROOT / rel
        dst = TARGET / rel
        if src.is_dir():
            shutil.copytree(src, dst)
            for f in dst.rglob("*"):
                if f.is_file():
                    count += 1
                    total_bytes += f.stat().st_size
        elif src.is_file():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            count += 1
            total_bytes += dst.stat().st_size

    print(f"Synced {count} files ({total_bytes / (1024 * 1024):.2f} MB) -> {TARGET}")


if __name__ == "__main__":
    sync()
