"""Isolation self-test for the server: ``luibui-worker-selbsttest`` inside the worker container.

Runs ``selftest.ok`` exactly like a real job (same runner, same environment, same scratch root)
next to a decoy directory with a file, and prints whether the job could read the worker's
environment, the decoy, the rule files or the network (ADR-002). Exit code 0 only if isolated.
"""

import json
import os
import sys
import uuid
from pathlib import Path

from luibui_worker.runner import Outcome, run_in_child
from luibui_worker.scratch import remove_scratch
from luibui_worker.selftest import pruefen


def main() -> int:
    if os.environ.get("LUIBUI_NETZ_ISOLIEREN") != "1":
        print("LUIBUI_NETZ_ISOLIEREN ist nicht 1: Jobs laufen ohne Isolation.")
        return 1
    root = Path(os.environ.get("SCRATCH_ROOT", "/scratch"))
    scratch = root / str(uuid.uuid4())
    koeder = root / f"selbsttest-koeder-{uuid.uuid4()}"
    try:
        scratch.mkdir(mode=0o700)
        koeder.mkdir(mode=0o700)
        (koeder / "fremd.txt").write_text("fremd")
        result = run_in_child(
            handler="luibui_worker.selftest:ok",
            job_id=scratch.name,
            kind="selftest.ok",
            payload={
                "eltern_pids": sorted({1, os.getpid()}),
                "fremde_datei": str(koeder / "fremd.txt"),
            },
            scratch=scratch,
            timeout=60,
        )
    finally:
        remove_scratch(scratch)
        remove_scratch(koeder)
    if result.outcome is not Outcome.OK or result.result is None:
        print(f"Job lief nicht: {result.outcome} {result.error}")
        return 1
    report = result.result.get("isolation")
    print(json.dumps(report, indent=2, ensure_ascii=False))
    probleme = pruefen(report)
    for p in probleme:
        print(f"FEHLER: {p}")
    if not probleme:
        print("OK: Job isoliert (ADR-002).")
    return 1 if probleme else 0


if __name__ == "__main__":
    sys.exit(main())
