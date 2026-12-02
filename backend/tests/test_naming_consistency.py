import json
from pathlib import Path

import pytest

from planner import build_plan, make_filename, validate_description

CASES = json.loads((Path(__file__).resolve().parents[2] / "shared" / "naming-cases.json").read_text())


@pytest.mark.parametrize("case", CASES["descriptions"], ids=lambda c: repr(c["input"])[:30])
def test_description_rules_match_shared_fixture(case):
    if case["valid"]:
        text = validate_description(case["input"])
        assert make_filename(2000, 1, text, 1, ".jpg") == f"2000-01-{case['slug']}-001.jpg"
    else:
        with pytest.raises(ValueError):
            validate_description(case["input"])


def test_same_timestamp_order_matches_shared_fixture(tmp_path, make_jpeg):
    for name in CASES["ordering"]["names"]:
        make_jpeg(tmp_path / name, exif_date="2025:08:02 09:00:00")

    plan = build_plan(tmp_path, Path(), "trip")

    assert [move.source.name for move in plan] == CASES["ordering"]["expected"]


@pytest.mark.parametrize("case", CASES["filenames"], ids=lambda c: c["expected"])
def test_filename_rules_match_shared_fixture(case):
    name = make_filename(case["year"], case["month"], case["description"], case["seq"], case["extension"])
    assert name == case["expected"]
