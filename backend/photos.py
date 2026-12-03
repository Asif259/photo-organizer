from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from PIL import Image, UnidentifiedImageError

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png"}

# EXIF tag 0x8769 points to a sub-block; inside it, tag 0x9003 is DateTimeOriginal.
EXIF_SUB_BLOCK_TAG = 0x8769
DATETIME_ORIGINAL_TAG = 0x9003
EXIF_DATE_FORMAT = "%Y:%m:%d %H:%M:%S"


@dataclass(frozen=True)
class PhotoDate:
    taken_at: datetime
    source: str  # "exif", "created", or "modified"


def scan_photos(folder: Path) -> list[Path]:
    """Return supported image files directly inside folder (not recursive)."""
    if not folder.is_dir():
        raise NotADirectoryError(f"Not a folder: {folder}")
    return sorted(
        path
        for path in folder.iterdir()
        if not path.is_symlink() and path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
    )


def read_exif_date(path: Path) -> datetime | None:
    """Return the EXIF capture date, or None if missing or unreadable."""
    try:
        with Image.open(path) as image:
            raw = image.getexif().get_ifd(EXIF_SUB_BLOCK_TAG).get(DATETIME_ORIGINAL_TAG)
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError):
        return None

    if not isinstance(raw, str):
        return None
    try:
        return datetime.strptime(raw, EXIF_DATE_FORMAT)
    except ValueError:
        return None


def file_date(path: Path) -> PhotoDate:
    """Use the creation time when the OS has one, otherwise the modification time."""
    stat = path.stat()
    # st_birthtime exists on macOS and BSD. Linux lacks it, and st_ctime is
    # not a creation time there, so we fall back to modification time instead.
    created = getattr(stat, "st_birthtime", None)
    if created is not None:
        return PhotoDate(datetime.fromtimestamp(created), "created")
    return PhotoDate(datetime.fromtimestamp(stat.st_mtime), "modified")


def get_photo_date(path: Path) -> PhotoDate:
    """Best available date: EXIF first, then file dates."""
    taken_at = read_exif_date(path)
    if taken_at is not None:
        return PhotoDate(taken_at, "exif")
    return file_date(path)
