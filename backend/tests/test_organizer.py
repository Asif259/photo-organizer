import errno
from pathlib import Path

import pytest

import organizer
from organizer import LOG_NAME, PlanConflictError, apply_plan, read_log, sha256_file
from planner import build_plan


@pytest.fixture
def layout(tmp_path, make_jpeg):
    source = tmp_path / "source"
    source.mkdir()
    make_jpeg(source / "a.jpg", exif_date="2025:08:02 09:00:00")
    make_jpeg(source / "b.jpg", exif_date="2025:08:20 09:00:00")
    return source, tmp_path / "organized"


def snapshot(folder: Path) -> dict[str, bytes]:
    return {p.name: p.read_bytes() for p in folder.iterdir() if p.is_file()}


def test_copies_into_monthly_folders_and_leaves_originals(layout):
    source, dest = layout
    before = snapshot(source)

    results = apply_plan(build_plan(source, Path(), "trip"), dest)

    assert [r.status for r in results] == ["copied", "copied"]
    assert (dest / "2025/08/2025-08-trip-001.jpg").exists()
    assert (dest / "2025/08/2025-08-trip-002.jpg").exists()
    assert snapshot(source) == before  # originals untouched


def test_rerun_skips_completed_copies(layout):
    source, dest = layout
    plan = build_plan(source, Path(), "trip")
    apply_plan(plan, dest)

    results = apply_plan(plan, dest)

    assert [r.status for r in results] == ["already_done", "already_done"]
    assert len(read_log(dest / LOG_NAME)) == 2


def test_new_earlier_photo_shifts_numbers_and_is_refused_not_skipped(layout, make_jpeg):
    # Regression for a silent-skip bug: a new photo renumbers the others.
    source, dest = layout
    apply_plan(build_plan(source, Path(), "trip"), dest)
    before = snapshot(dest / "2025/08")
    make_jpeg(source / "x.jpg", exif_date="2025:08:01 09:00:00")  # earliest in August

    with pytest.raises(PlanConflictError):
        apply_plan(build_plan(source, Path(), "trip"), dest)

    assert snapshot(dest / "2025/08") == before  # nothing copied, nothing overwritten


def test_never_overwrites_an_unrecorded_file(layout):
    source, dest = layout
    plan = build_plan(source, Path(), "trip")
    target = dest / plan[0].destination
    target.parent.mkdir(parents=True)
    target.write_bytes(b"someone else's file")

    results = apply_plan(plan, dest)

    assert results[0].status == "conflict"
    assert target.read_bytes() == b"someone else's file"
    assert results[1].status == "copied"


def test_log_records_checksum_matching_the_copy(layout):
    source, dest = layout
    apply_plan(build_plan(source, Path(), "trip"), dest)

    record = read_log(dest / LOG_NAME)["2025/08/2025-08-trip-001.jpg"]

    assert record["sha256"] == sha256_file(source / "a.jpg")


def test_torn_or_malformed_log_lines_are_ignored(layout):
    source, dest = layout
    apply_plan(build_plan(source, Path(), "trip"), dest)
    log = dest / LOG_NAME
    log.write_text(
        log.read_text()
        + '{"destination": "2025/08/half'  # crash mid-write
        + '\n{"destination": "no-source-key"}\n'  # valid JSON, wrong shape
    )

    assert len(read_log(log)) == 2


def test_unowned_part_file_is_preserved(layout):
    source, dest = layout
    plan = build_plan(source, Path(), "trip")
    stale = dest / "2025/08/2025-08-trip-001.jpg.part"
    stale.parent.mkdir(parents=True)
    stale.write_bytes(b"partial")

    results = apply_plan(plan, dest)

    assert results[0].status == "copied"
    assert stale.read_bytes() == b"partial"


def test_fallback_without_hard_links_keeps_no_overwrite(layout, monkeypatch):
    # exFAT and some network drives reject os.link. The fallback must still refuse overwrites.
    source, dest = layout

    def no_hard_links(src, dst):
        raise OSError(errno.EPERM, "hard links not supported")

    monkeypatch.setattr(organizer.os, "link", no_hard_links)
    plan = build_plan(source, Path(), "trip")

    results = apply_plan(plan, dest)

    assert [r.status for r in results] == ["copied", "copied"]
    assert (dest / plan[0].destination).read_bytes() == (source / "a.jpg").read_bytes()
    assert not (dest / (plan[0].destination.as_posix() + ".part")).exists()


def test_fallback_refuses_existing_destination(layout, monkeypatch, tmp_path):
    source, _ = layout

    def no_hard_links(src, dst):
        raise OSError(errno.EPERM, "hard links not supported")

    monkeypatch.setattr(organizer.os, "link", no_hard_links)
    target = tmp_path / "taken.jpg"
    target.write_bytes(b"keep me")

    with pytest.raises(FileExistsError):
        organizer.copy_no_overwrite(source / "a.jpg", target)

    assert target.read_bytes() == b"keep me"


def test_corrupted_image_is_copied_with_modified_date_label(tmp_path):
    source = tmp_path / "source"
    source.mkdir()
    (source / "broken.jpg").write_bytes(b"not really a jpeg")
    dest = tmp_path / "organized"

    plan = build_plan(source, Path(), "")
    results = apply_plan(plan, dest)

    assert plan[0].date_source in {"created", "modified"}
    assert results[0].status == "copied"


def test_invalid_description_is_rejected_before_any_copy(layout):
    source, dest = layout

    with pytest.raises(ValueError):
        build_plan(source, Path(), "../escape")

    assert not dest.exists()


def test_modified_copy_is_reported_on_resume(layout):
    source, dest = layout
    plan = build_plan(source, Path(), "")
    apply_plan(plan, dest)
    (dest / plan[0].destination).write_bytes(b"changed")
    assert apply_plan(plan, dest)[0].status == "conflict"


def test_concurrent_copies_leave_one_verified_destination(layout):
    from concurrent.futures import ThreadPoolExecutor

    source, dest = layout
    target = dest / "out.jpg"

    def copy():
        try:
            return organizer.copy_no_overwrite(source / "a.jpg", target)
        except FileExistsError:
            return "exists"

    with ThreadPoolExecutor(2) as pool:
        outcomes = list(pool.map(lambda _: copy(), range(2)))
    assert sorted(outcomes) == sorted(["exists", sha256_file(source / "a.jpg")])
    assert target.read_bytes() == (source / "a.jpg").read_bytes()
