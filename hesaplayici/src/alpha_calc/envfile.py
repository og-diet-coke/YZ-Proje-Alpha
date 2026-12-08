"""hesaplayici/.env → ortam değişkenleri (yerel geliştirme kolaylığı; Windows'ta elle `set` gerekmesin).

Zaten tanımlı değişkenler EZİLMEZ (barındırmadaki ayarlar her zaman önceliklidir). Değerler ekrana yazılmaz.
"""
from __future__ import annotations
import os
from pathlib import Path

DEFAULT_PATH = Path(__file__).resolve().parents[2] / ".env"


def load_dotenv(path: Path | str = DEFAULT_PATH) -> list[str]:
    path = Path(path)
    if os.getenv("ALPHA_NO_DOTENV") == "1" and path == DEFAULT_PATH:  # testler (tests/conftest.py)
        return []
    if not path.exists():
        return []
    keys = []
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip(), v.split(" #")[0].strip().strip('"').strip("'")
        if k and v and k not in os.environ:
            os.environ[k] = v
            keys.append(k)
    return keys
