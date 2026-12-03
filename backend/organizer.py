"""Copy planned photos into organized folders. Originals are only read, never moved or renamed."""

import hashlib
import json
import os
import shutil
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from planner import PlannedMove

LOG_NAME = ".organize-log.jsonl"
CHUNK_SIZE = 1024 * 1024  # 1 MiB: memory stays flat no matter how big the photo is


class PlanConflictError(Exception):
    """The new plan assigns a destination that an earlier run gave to a different photo."""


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


def _copy_exclusive(source: Path, destination: Path) -> None:
    """Fallback for filesystems without hard links (exFAT, FAT, some network shares).
    'xb' fails if the destination exists, so the no-overwrite guarantee still holds."""
    with source.open("rb") as src:
        with destination.open("xb") as dst:  # FileExistsError here: not ours, leave it alone
            try:
                shutil.copyfileobj(src, dst, CHUNK_SIZE)
            except BaseException:
                destination.unlink(missing_ok=True)  # we created it, so we clean it up
                raise


def copy_no_overwrite(source: Path, destination: Path) -> str:
    """Copy source to destination. Fails if destination exists. Returns the sha256 of what was written."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(dir=destination.parent, suffix=".part")
    temp = Path(name)
    digest = hashlib.sha256()
    try:
        with os.fdopen(fd, "wb") as dst, source.open("rb") as src:
            for chunk in iter(lambda: src.read(CHUNK_SIZE), b""):
                digest.update(chunk)
                dst.write(chunk)
        try:
            # os.link is atomic and refuses to replace an existing file.
            os.link(temp, destination)
        except FileExistsError:
            raise
        except OSError:
            _copy_exclusive(temp, destination)
    finally:
        temp.unlink(missing_ok=True)

    if sha256_file(destination) != digest.hexdigest():
        destination.unlink()
        raise OSError("Checksum mismatch after copy; copy removed")
    return digest.hexdigest()


def read_log(log_path: Path) -> dict[str, dict]:
    """Map destination -> record for every completed copy. Skips a torn or malformed line."""
    records: dict[str, dict] = {}
    if not log_path.exists():
        return records
    for line in log_path.read_text(encoding="utf-8").splitlines():
        try:
            record = json.loads(line)
            record["source"]  # must exist; a KeyError marks the line as malformed
            records[record["destination"]] = record
        except (json.JSONDecodeError, KeyError, TypeError):
            continue  # a crash during append can leave one partial line
    return records


def append_log(log_path: Path, record: dict) -> None:
    with log_path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record) + "\n")
        handle.flush()
        os.fsync(handle.fileno())


def apply_plan(plan: list[PlannedMove], dest_root: Path) -> list[ApplyResult]:
    """Copy each planned photo. Safe to re-run: finished copies are skipped via the log.

    Raises PlanConflictError before copying anything if an earlier run used a planned
    destination for a different source. Numbers shift when photos are added, so this
    catches that instead of silently skipping a photo.
    """
    dest_root.mkdir(parents=True, exist_ok=True)
    log_path = dest_root / LOG_NAME
    if log_path.is_symlink() or (log_path.exists() and (not log_path.is_file() or log_path.stat().st_nlink != 1)):
        raise PlanConflictError("Recovery log must be a regular, unlinked file.")
    root = dest_root.resolve()
    for move in plan:
        target = dest_root / move.destination
        if move.destination.is_absolute() or ".." in move.destination.parts or not target.resolve().is_relative_to(root):
            raise PlanConflictError("Planned destination is outside the output folder.")
    records = read_log(log_path)

    clashes = [
        move for move in plan
        if move.destination.as_posix() in records
        and records[move.destination.as_posix()]["source"] != str(move.source)
    ]
    if clashes:
        raise PlanConflictError(
            f"{len(clashes)} destination(s) were used by different photos in an earlier run. "
            "Nothing was copied. Use a new destination folder."
        )

    results: list[ApplyResult] = []
    for move in plan:
        key = move.destination.as_posix()
        target = dest_root / move.destination

        if key in records and target.exists():
            try:
                digest = records[key].get("sha256")
                matches = digest == sha256_file(target) == sha256_file(move.source)
                status = "already_done" if matches else "conflict"
                results.append(ApplyResult(move.source, target, status, "" if matches else "checksum changed"))
            except OSError as error:
                results.append(ApplyResult(move.source, target, "error", str(error)))
            continue
        if target.exists():
            # Never overwrite a file this log does not explain.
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
