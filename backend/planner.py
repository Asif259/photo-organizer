import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from photos import get_photo_date, scan_photos

# Shared rule. The API schema and the frontend use the same pattern and max length.
DESCRIPTION_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9 \-]*$"
DESCRIPTION_MAX_LENGTH = 40
_DESCRIPTION_RE = re.compile(DESCRIPTION_PATTERN)


@dataclass(frozen=True)
class PlannedMove:
    source: Path
    destination: Path  # relative to the organized root, e.g. 2025/08/2025-08-trip-001.jpg
    date_source: str


def validate_description(description: str) -> str:
    """Return the trimmed description, or raise ValueError. Empty means no description."""
    text = description.strip()
    if len(text) > DESCRIPTION_MAX_LENGTH:
        raise ValueError(f"Description longer than {DESCRIPTION_MAX_LENGTH} characters")
    if text and not _DESCRIPTION_RE.match(text):
        raise ValueError("Description may only contain letters, digits, spaces and hyphens")
    return text


def make_filename(year: int, month: int, description: str, seq: int, extension: str) -> str:
    slug = "-".join(description.lower().split()) or "photo"
    return f"{year}-{month:02d}-{slug}-{seq:03d}{extension.lower()}"


def build_plan(folder: Path, output_root: Path, description: str) -> list[PlannedMove]:
    """Read-only: describe where each photo would go. Moves nothing."""
    description = validate_description(description)
    dated = [(path, get_photo_date(path)) for path in scan_photos(folder)]
    dated.sort(key=lambda item: (item[1].taken_at, item[0].name))

    counts: defaultdict[tuple[int, int], int] = defaultdict(int)
    plan = []
    for path, photo_date in dated:
        year, month = photo_date.taken_at.year, photo_date.taken_at.month
        counts[(year, month)] += 1
        name = make_filename(year, month, description, counts[(year, month)], path.suffix)
        destination = output_root / str(year) / f"{month:02d}" / name
        plan.append(PlannedMove(path, destination, photo_date.source))
    return plan
