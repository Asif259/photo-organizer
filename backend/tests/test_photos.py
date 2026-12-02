from datetime import datetime

import pytest

from photos import get_photo_date, read_exif_date, scan_photos


def test_scan_returns_only_supported_images(tmp_path, make_jpeg):
    make_jpeg(tmp_path / "b.JPG")
    make_jpeg(tmp_path / "a.jpeg")
    (tmp_path / "notes.txt").write_text("hello")
    (tmp_path / "sub").mkdir()

    names = [p.name for p in scan_photos(tmp_path)]

    assert names == ["a.jpeg", "b.JPG"]


def test_scan_rejects_missing_folder(tmp_path):
    with pytest.raises(NotADirectoryError):
        scan_photos(tmp_path / "does-not-exist")


def test_exif_date_is_read(tmp_path, make_jpeg):
    path = make_jpeg(tmp_path / "trip.jpg", exif_date="2025:08:14 10:30:00")

    assert read_exif_date(path) == datetime(2025, 8, 14, 10, 30, 0)
    assert get_photo_date(path).source == "exif"


def test_missing_exif_falls_back_to_file_date(tmp_path, make_jpeg):
    path = make_jpeg(tmp_path / "plain.jpg")

    result = get_photo_date(path)

    assert read_exif_date(path) is None
    assert result.source in {"created", "modified"}


def test_corrupt_file_does_not_crash(tmp_path):
    path = tmp_path / "broken.jpg"
    path.write_bytes(b"this is not an image")

    result = get_photo_date(path)

    assert read_exif_date(path) is None
    assert result.source in {"created", "modified"}


def test_bad_exif_text_is_ignored(tmp_path, make_jpeg):
    path = make_jpeg(tmp_path / "bad.jpg", exif_date="not a date")

    assert read_exif_date(path) is None
