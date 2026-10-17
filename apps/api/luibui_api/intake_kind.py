"""Child process of ``intake_prozess``: one intake step, JSON in on stdin, JSON out on stdout.

Imports only the engine, never the API's settings: there is nothing secret to read here.
"""

import json
import sys
from pathlib import Path
from typing import Any

from luibui_scan.intake.errors import IntakeRejectedError
from luibui_scan.intake.safe_extract import extract_archive
from luibui_scan.intake.safe_git import GitError, clone_into, tag_commits


def ausfuehren(auftrag: dict[str, Any]) -> Any:
    op = auftrag["op"]
    if op == "entpacken":
        return extract_archive(Path(auftrag["archiv"]), Path(auftrag["root"]))
    if op == "klonen":
        r = clone_into(
            str(auftrag["url"]),
            Path(auftrag["root"]),
            Path(auftrag["work"]),
            timeout=float(auftrag["timeout"]),
            tag=auftrag.get("tag"),
        )
        return {
            "url": r.url,
            "commit": r.commit,
            "files": r.files,
            "symlinks": r.symlinks,
            "submodules": r.submodules,
        }
    if op == "tags":
        return tag_commits(str(auftrag["url"]), list(auftrag["tags"]), Path(auftrag["work"]))
    raise KeyError(op)


def main() -> int:
    auftrag = json.load(sys.stdin)
    try:
        antwort: dict[str, Any] = {"ok": True, "ergebnis": ausfuehren(auftrag)}
    except IntakeRejectedError as exc:
        antwort = {
            "ok": False,
            "art": "intake",
            "grund": exc.grund.value,
            "pfad": exc.pfad,
            "detail": exc.detail,
        }
    except GitError as exc:
        antwort = {"ok": False, "art": "git", "text": str(exc)}
    except ValueError as exc:
        antwort = {"ok": False, "art": "wert", "text": str(exc)}
    except Exception as exc:
        antwort = {"ok": False, "art": "fehler", "text": type(exc).__name__}
    json.dump(antwort, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
