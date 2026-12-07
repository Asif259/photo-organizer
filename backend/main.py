import os
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from ai import router as ai_router
from photos import get_photo_date, scan_photos
from planner import build_plan
from schemas import PhotoInfo, PlanItem, PlanRequest, PlanResponse

app = FastAPI(title="Photo Organizer API")

# Environment variables (set in .env locally, or in the Vercel dashboard when deployed).
# CORS_ORIGINS: comma-separated list of frontend origins allowed to call this API. Never "*".
# SAMPLE_DIR: server-side folder the API reads. Clients cannot choose it.
CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
SAMPLE_DIR = Path(os.environ.get("SAMPLE_DIR", Path(__file__).resolve().parent.parent / "sample_photos"))

# Browser calls from the frontend are cross-origin (different host or port).
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)


app.include_router(ai_router(CORS_ORIGINS))


def get_sample_dir() -> Path:
    """The only folder the API reads. Clients never send a path."""
    return SAMPLE_DIR


SampleDir = Annotated[Path, Depends(get_sample_dir)]


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/photos", response_model=list[PhotoInfo])
def list_photos(sample_dir: SampleDir) -> list[PhotoInfo]:
    try:
        paths = scan_photos(sample_dir)
    except NotADirectoryError:
        # Server misconfiguration. Do not echo the server path back to the client.
        raise HTTPException(status_code=500, detail="Sample folder is not available")

    photos = []
    for path in paths:
        photo_date = get_photo_date(path)
        photos.append(
            PhotoInfo(name=path.name, taken_at=photo_date.taken_at, date_source=photo_date.source)
        )
    return photos


@app.post("/api/plan", response_model=PlanResponse)
def create_plan(body: PlanRequest, sample_dir: SampleDir) -> PlanResponse:
    try:
        moves = build_plan(sample_dir, Path(), body.description)
    except NotADirectoryError:
        raise HTTPException(status_code=500, detail="Sample folder is not available")

    items = [
        PlanItem(
            source_name=move.source.name,
            destination=str(move.destination),
            date_source=move.date_source,
        )
        for move in moves
    ]
    return PlanResponse(description=body.description, total=len(items), items=items)
