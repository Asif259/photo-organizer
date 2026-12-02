"""Local command-line tool. Dry run by default; add --apply to copy files.

Usage:
  ../.venv/bin/python organize_cli.py SOURCE_DIR DEST_DIR --description "summer trip"
  ../.venv/bin/python organize_cli.py SOURCE_DIR DEST_DIR --description "summer trip" --apply
"""

import argparse
import sys
from pathlib import Path

from organizer import PlanConflictError, apply_plan
from planner import build_plan, validate_description


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Copy photos into YYYY/MM folders.")
    parser.add_argument("source", type=Path, help="folder with photos (read only)")
    parser.add_argument("dest", type=Path, help="folder to create the organized copies in")
    parser.add_argument("--description", default="", help="letters, digits, spaces, hyphens; max 40")
    parser.add_argument("--apply", action="store_true", help="actually copy files (default is dry run)")
    args = parser.parse_args(argv)

    try:
        description = validate_description(args.description)
        source = args.source.resolve()
        dest = args.dest.resolve()
        if source == dest:
            raise ValueError("Destination must differ from source")
        plan = build_plan(source, Path(), description)
    except (ValueError, NotADirectoryError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2

    if not args.apply:
        for move in plan:
            print(f"{move.source.name:<30} -> {dest / move.destination}  [{move.date_source}]")
        print(f"\nDry run: {len(plan)} file(s) planned. Nothing copied. Add --apply to copy.")
        return 0

    try:
        results = apply_plan(plan, dest)
    except PlanConflictError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    counts: dict[str, int] = {}
    for result in results:
        counts[result.status] = counts.get(result.status, 0) + 1
        if result.status != "copied":
            print(f"{result.status}: {result.source.name}: {result.detail}", file=sys.stderr)
    print("Summary: " + ", ".join(f"{k}={v}" for k, v in sorted(counts.items())))
    return 0 if set(counts) <= {"copied", "already_done"} else 1


if __name__ == "__main__":
    raise SystemExit(main())
