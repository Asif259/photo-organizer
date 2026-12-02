from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

from planner import DESCRIPTION_MAX_LENGTH, DESCRIPTION_PATTERN

DateSource = Literal["exif", "created", "modified"]

# Letters, digits, spaces, hyphens only. Blocks "/", "..", and other path-like input.
Description = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=DESCRIPTION_MAX_LENGTH,
        pattern=DESCRIPTION_PATTERN,
    ),
]


class PhotoInfo(BaseModel):
    name: str
    taken_at: datetime
    date_source: DateSource


class PlanRequest(BaseModel):
    description: Description


class PlanItem(BaseModel):
    source_name: str
    destination: str  # relative to the organized root, e.g. "2025/08/2025-08-trip-001.jpg"
    date_source: DateSource


class PlanResponse(BaseModel):
    description: str
    total: int
    items: list[PlanItem]
