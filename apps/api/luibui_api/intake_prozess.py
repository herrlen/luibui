"""Unpacking archives and Git clones in a short-lived child process without secrets.

The API process holds MASTER_KEY, REGISTER_SIGNING_KEY, the database login and PayPal keys.
Archive parsing (zipfile, tarfile) and the copy of a Git working tree handle hostile input, so
they run in ``python -I -m luibui_api.intake_kind`` with an allowlisted environment and its own
process group, killed on timeout. The API process is not dumpable (``schuetzen``), so the child
cannot read its environment through /proc either. Limits and checks are exactly those of the
engine's intake: the child calls the same functions.

Same signatures as the engine functions they replace, so callers and tests stay unchanged.
"""

import contextlib
import ctypes
import json
import logging
import os
import shutil
import signal
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from luibui_scan.intake.errors import Ablehnung, IntakeRejectedError
from luibui_scan.intake.safe_git import CLONE_TIMEOUT_SECONDS, CloneResult, GitError

log = logging.getLogger(__name__)

EXTRACT_TIMEOUT_SECONDS = 120.0
ENV_KEEP = ("LANG", "LC_ALL", "TZ")
MAX_ANTWORT_BYTES = 8 * 1024 * 1024


class IntakeProzessError(Exception):
    """The child crashed, timed out or answered nonsense. Content-free."""


def _linux() -> bool:
    return sys.platform.startswith("linux")


def schuetzen() -> bool:
    """PR_SET_DUMPABLE=0 for this process (Linux): same-UID processes cannot read its environ."""
    if not _linux():
        return False
    libc = ctypes.CDLL(None, use_errno=True)
    return int(libc.prctl(4, ctypes.c_ulong(0), 0, 0, 0)) == 0  # PR_SET_DUMPABLE


def kind_env(home: Path) -> dict[str, str]:
    env = {k: os.environ[k] for k in ENV_KEEP if k in os.environ}
    env |= {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": str(home), "TMPDIR": str(home)}
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    return env


def _aufrufen(auftrag: dict[str, Any], arbeitsordner: Path, timeout: float) -> Any:
    arbeitsordner.mkdir(parents=True, exist_ok=True)
    home = Path(tempfile.mkdtemp(dir=arbeitsordner, prefix=".intake-"))
    try:
        proc = subprocess.Popen(
            [sys.executable, "-I", "-m", "luibui_api.intake_kind"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            cwd=home,
            env=kind_env(home),
            start_new_session=True,
            close_fds=True,
        )
        try:
            stdout, _ = proc.communicate(json.dumps(auftrag).encode(), timeout=timeout)
        except subprocess.TimeoutExpired:
            raise IntakeProzessError("Zeitlimit überschritten") from None
        finally:
            with contextlib.suppress(ProcessLookupError, PermissionError):
                os.killpg(proc.pid, signal.SIGKILL)  # git and anything else it started
            proc.wait()
    finally:
        shutil.rmtree(home, ignore_errors=True)
    if len(stdout) > MAX_ANTWORT_BYTES:
        raise IntakeProzessError("Antwort zu groß")
    try:
        antwort = json.loads(stdout)
    except ValueError:
        antwort = None
    if not isinstance(antwort, dict):
        raise IntakeProzessError(f"Prozess abgestürzt (Exit-Code {proc.returncode})")
    if antwort.get("ok") is True:
        return antwort.get("ergebnis")
    art = antwort.get("art")
    if art == "intake":
        try:
            grund = Ablehnung(str(antwort.get("grund")))
        except ValueError:
            raise IntakeProzessError("unbekannte Ablehnung") from None
        pfad, detail = antwort.get("pfad"), antwort.get("detail")
        raise IntakeRejectedError(
            grund,
            pfad if isinstance(pfad, str) else None,
            detail if isinstance(detail, str) else None,
        )
    if art == "git":
        raise GitError(str(antwort.get("text", ""))[:200])
    if art == "wert":
        raise ValueError(str(antwort.get("text", ""))[:200])
    raise IntakeProzessError(f"Fehler {str(antwort.get('text', ''))[:100]}")


def extract_archive(archive: Path, root: Path) -> list[str]:
    files = _aufrufen(
        {"op": "entpacken", "archiv": str(archive), "root": str(root)},
        root.parent,
        EXTRACT_TIMEOUT_SECONDS,
    )
    return [str(f) for f in files]


def clone_into(
    raw_url: str,
    root: Path,
    work_dir: Path,
    *,
    timeout: float = CLONE_TIMEOUT_SECONDS,
    tag: str | None = None,
) -> CloneResult:
    e = _aufrufen(
        {
            "op": "klonen",
            "url": raw_url,
            "root": str(root),
            "work": str(work_dir),
            "timeout": timeout,
            "tag": tag,
        },
        work_dir,
        timeout + 30,
    )
    return CloneResult(
        url=str(e["url"]),
        commit=str(e["commit"]),
        files=[str(f) for f in e["files"]],
        symlinks=[str(s) for s in e["symlinks"]],
        submodules=bool(e["submodules"]),
    )


def tag_commits(raw_url: str, tags: list[str], work_dir: Path) -> dict[str, str]:
    e = _aufrufen({"op": "tags", "url": raw_url, "tags": tags, "work": str(work_dir)}, work_dir, 50)
    return {str(k): str(v) for k, v in dict(e).items()}
