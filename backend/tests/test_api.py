import pytest
from fastapi.testclient import TestClient

from main import app, get_sample_dir


@pytest.fixture
def sample_dir(tmp_path, make_jpeg):
    make_jpeg(tmp_path / "a.jpg", exif_date="2025:08:02 09:00:00")
    make_jpeg(tmp_path / "b.jpg", exif_date="2025:08:20 09:00:00")
    return tmp_path


@pytest.fixture
def client(sample_dir):
    app.dependency_overrides[get_sample_dir] = lambda: sample_dir
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_list_photos_returns_metadata(client):
    response = client.get("/api/photos")

    assert response.status_code == 200
    body = response.json()
    assert [p["name"] for p in body] == ["a.jpg", "b.jpg"]
    assert body[0]["date_source"] == "exif"
    assert body[0]["taken_at"].startswith("2025-08-02T09:00:00")


def test_plan_returns_relative_destinations(client):
    response = client.post("/api/plan", json={"description": "vacation"})

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert [i["destination"] for i in body["items"]] == [
        "2025/08/2025-08-vacation-001.jpg",
        "2025/08/2025-08-vacation-002.jpg",
    ]
    assert not any(i["destination"].startswith("/") for i in body["items"])


@pytest.mark.parametrize("bad", ["", "   ", "../etc", "a/b", "x" * 41, "trip!"])
def test_plan_rejects_bad_description(client, bad):
    response = client.post("/api/plan", json={"description": bad})

    assert response.status_code == 422


def test_plan_ignores_client_supplied_folder(client, sample_dir):
    # Extra fields are dropped by Pydantic. The server still uses its own folder.
    response = client.post(
        "/api/plan",
        json={"description": "trip", "folder": "/etc", "output_root": "/tmp"},
    )

    assert response.status_code == 200
    assert "/etc" not in response.text
    assert response.json()["total"] == 2


def test_missing_sample_folder_hides_server_path(client, sample_dir):
    missing = sample_dir / "does-not-exist"
    app.dependency_overrides[get_sample_dir] = lambda: missing

    response = client.get("/api/photos")

    assert response.status_code == 500
    assert str(missing) not in response.text
    assert "does-not-exist" not in response.text


def test_cors_refuses_unlisted_origin(client):
    response = client.options(
        "/api/plan",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )

    assert "access-control-allow-origin" not in response.headers


def test_cors_allows_frontend_origin(client):
    response = client.options(
        "/api/plan",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
