from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from photos import get_photo_date, scan_photos


@dataclass(frozen=True)
class PlannedMove:
    source: Path
    destination: Path
    date_source: str


def make_filename(year: int, month: int, description: str, seq: int, extension: str) -> str:
    slug = "-".join(description.lower().split()) or "photo"
    return f"{year}-{month:02d}-{slug}-{seq:03d}{extension.lower()}"


def build_plan(folder: Path, output_root: Path, description: str) -> list[PlannedMove]:
    """Read-only: describe where each photo would go. Moves nothing."""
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
