from pathlib import Path

import pytest
from PIL import Image


@pytest.fixture
def make_jpeg():
    """Create a tiny JPEG in a temp folder, optionally with an EXIF capture date."""

    def _make(path: Path, exif_date: str | None = None) -> Path:
        image = Image.new("RGB", (8, 8), "red")
        if exif_date is None:
            image.save(path)
        else:
            exif = Image.Exif()
            exif[0x8769] = {0x9003: exif_date}  # DateTimeOriginal
            image.save(path, exif=exif)
        return path

    return _make
