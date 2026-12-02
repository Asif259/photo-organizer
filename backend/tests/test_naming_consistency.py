import json
from pathlib import Path

import pytest

from planner import make_filename, validate_description

CASES = json.loads((Path(__file__).resolve().parents[2] / "shared" / "naming-cases.json").read_text())


@pytest.mark.parametrize("case", CASES["descriptions"], ids=lambda c: repr(c["input"])[:30])
def test_description_rules_match_shared_fixture(case):
    if case["valid"]:
        text = validate_description(case["input"])
        assert make_filename(2000, 1, text, 1, ".jpg") == f"2000-01-{case['slug']}-001.jpg"
    else:
        with pytest.raises(ValueError):
            validate_description(case["input"])


@pytest.mark.parametrize("case", CASES["filenames"], ids=lambda c: c["expected"])
def test_filename_rules_match_shared_fixture(case):
    name = make_filename(case["year"], case["month"], case["description"], case["seq"], case["extension"])
    assert name == case["expected"]
