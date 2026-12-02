from fastapi import FastAPI

app = FastAPI(title="Photo Organizer API")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
