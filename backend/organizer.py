"""Copy planned photos into organized folders. Originals are only read, never moved or renamed."""

import hashlib
import json
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from planner import PlannedMove

LOG_NAME = ".organize-log.jsonl"
CHUNK_SIZE = 1024 * 1024  # 1 MiB: memory stays flat no matter how big the photo is


@dataclass(frozen=True)
class ApplyResult:
    source: Path
    destination: Path
    status: str  # "copied", "already_done", "conflict", "error"
    detail: str = ""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK_SIZE), b""):
            digest.update(chunk)
    return digest.hexdigest()


def copy_no_overwrite(source: Path, destination: Path) -> str:
    """Copy source to destination. Fails if destination exists. Returns the sha256 of what was written."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    temp = destination.with_name(destination.name + ".part")
    temp.unlink(missing_ok=True)  # leftover from an earlier crash; safe to remove, we made it

    digest = hashlib.sha256()
    try:
        with source.open("rb") as src, temp.open("xb") as dst:
            for chunk in iter(lambda: src.read(CHUNK_SIZE), b""):
                digest.update(chunk)
                dst.write(chunk)
        # os.link is atomic and refuses to replace an existing file: no overwrite race.
        os.link(temp, destination)
    finally:
        temp.unlink(missing_ok=True)

    if sha256_file(destination) != digest.hexdigest():
        destination.unlink()
        raise OSError("Checksum mismatch after copy; copy removed")
    return digest.hexdigest()


def read_log(log_path: Path) -> dict[str, dict]:
    """Map destination -> record for every completed copy. Skips a torn final line."""
    records: dict[str, dict] = {}
    if not log_path.exists():
        return records
    for line in log_path.read_text(encoding="utf-8").splitlines():
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            continue  # a crash during append can leave one partial line
        records[record["destination"]] = record
    return records


def append_log(log_path: Path, record: dict) -> None:
    with log_path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record) + "\n")
        handle.flush()
        os.fsync(handle.fileno())


def apply_plan(plan: list[PlannedMove], dest_root: Path) -> list[ApplyResult]:
    """Copy each planned photo. Safe to re-run: finished copies are skipped via the log."""
    dest_root.mkdir(parents=True, exist_ok=True)
    log_path = dest_root / LOG_NAME
    done = read_log(log_path)
    results: list[ApplyResult] = []

    for move in plan:
        key = move.destination.as_posix()
        target = dest_root / move.destination

        if key in done and target.exists():
            results.append(ApplyResult(move.source, target, "already_done"))
            continue
        if target.exists():
            # Never overwrite: a file we did not record is not ours to replace.
            results.append(ApplyResult(move.source, target, "conflict", "destination already exists"))
            continue

        try:
            digest = copy_no_overwrite(move.source, target)
        except FileExistsError:
            results.append(ApplyResult(move.source, target, "conflict", "destination already exists"))
            continue
        except OSError as error:
            results.append(ApplyResult(move.source, target, "error", str(error)))
            continue

        append_log(
            log_path,
            {
                "source": str(move.source),
                "destination": key,
                "sha256": digest,
                "at": datetime.now(timezone.utc).isoformat(),
            },
        )
        results.append(ApplyResult(move.source, target, "copied"))

    return results
