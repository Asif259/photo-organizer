from planner import build_plan, make_filename


def test_make_filename_matches_spec():
    name = make_filename(2025, 8, "Summer Vacation", 1, ".JPG")

    assert name == "2025-08-summer-vacation-001.jpg"


def test_empty_description_uses_photo():
    assert make_filename(2025, 1, "   ", 12, ".png") == "2025-01-photo-012.png"


def test_plan_groups_by_year_and_month_in_order(tmp_path, make_jpeg):
    source = tmp_path / "source"
    source.mkdir()
    make_jpeg(source / "c.jpg", exif_date="2025:08:20 09:00:00")
    make_jpeg(source / "a.jpg", exif_date="2025:08:02 09:00:00")
    make_jpeg(source / "b.jpg", exif_date="2024:12:31 23:00:00")
    out = tmp_path / "organized"

    plan = build_plan(source, out, "vacation")

    destinations = [move.destination for move in plan]
    assert destinations == [
        out / "2024" / "12" / "2024-12-vacation-001.jpg",
        out / "2025" / "08" / "2025-08-vacation-001.jpg",
        out / "2025" / "08" / "2025-08-vacation-002.jpg",
    ]
    assert [move.source.name for move in plan] == ["b.jpg", "a.jpg", "c.jpg"]
    assert all(move.date_source == "exif" for move in plan)


def test_plan_does_not_touch_source_files(tmp_path, make_jpeg):
    source = tmp_path / "source"
    source.mkdir()
    photo = make_jpeg(source / "a.jpg", exif_date="2025:01:01 00:00:00")
    before = (photo.read_bytes(), photo.stat().st_mtime_ns)

    build_plan(source, tmp_path / "organized", "trip")

    assert (photo.read_bytes(), photo.stat().st_mtime_ns) == before
    assert not (tmp_path / "organized").exists()
    assert sorted(p.name for p in source.iterdir()) == ["a.jpg"]
