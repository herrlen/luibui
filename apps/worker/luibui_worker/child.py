"""Entry point of the child process: ``python -m luibui_worker.child``.

Reads one job as JSON from stdin, runs the handler and writes {"ok": true, "result": …} to stdout.
Progress goes as JSON lines to the file descriptor the parent names in ``fortschritt_fd``.
On an exception it writes only the exception type and exits with 1, so package content from the
message never reaches the parent or the database.
"""

import contextlib
import importlib
import json
import os
import sys
import traceback
from pathlib import Path
from typing import Any

from luibui_worker.handlers import Handler, JobContext
from luibui_worker.sandbox import IsolationError, isolate


def load_handler(dotted: str) -> Handler:
    module_name, _, attr = dotted.partition(":")
    handler: Handler = getattr(importlib.import_module(module_name), attr)
    return handler


def main() -> int:
    request: dict[str, Any] = json.load(sys.stdin)
    if os.environ.get("LUIBUI_NETZ_ISOLIEREN") == "1":
        # Network, mounts, PID namespace, capabilities, seccomp (sandbox.py, ADR-002). Fails
        # closed. Returns only in PID 1 of the job's PID namespace.
        werkzeug = request.get("werkzeug")
        try:
            isolate(Path(request["scratch"]), Path(werkzeug) if werkzeug else None)
        except IsolationError as exc:
            print(f"isolation failed: {exc}", file=sys.stderr)
            json.dump({"ok": False, "error": "Isolation nicht möglich"}, sys.stdout)
            return 1
    fd = request.get("fortschritt_fd")
    kanal = os.fdopen(fd, "w", buffering=1, encoding="utf-8") if isinstance(fd, int) else None

    def melden(nachricht: dict[str, Any]) -> None:
        if kanal is not None:
            with contextlib.suppress(OSError):  # the parent may have stopped reading
                kanal.write(json.dumps(nachricht) + "\n")

    ctx = JobContext(
        job_id=request["job_id"],
        kind=request["kind"],
        payload=request["payload"],
        scratch=Path(request["scratch"]),
        melden=melden,
    )
    try:
        result = load_handler(request["handler"])(ctx)
    except Exception as exc:
        traceback.print_exc(file=sys.stderr)
        json.dump({"ok": False, "error": type(exc).__name__}, sys.stdout)
        return 1
    json.dump({"ok": True, "result": result}, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
