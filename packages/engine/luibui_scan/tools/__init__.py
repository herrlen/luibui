"""Narrow adapters for external scanners (CLAUDE.md: subprocess with timeout, parsed JSON output,
never called directly from the pipeline)."""

import os
from pathlib import Path


class ToolError(Exception):
    """The scanner is missing, timed out or produced unusable output. Never contains content."""


def werkzeug_ordner(root: Path) -> Path:
    """Where scanners get their own HOME and temp files: never inside the scanned ``root``.

    The worker sets ``LUIBUI_WERKZEUG_ORDNER`` to a private directory per job, because its
    isolated child cannot write next to the scratch directory (ADR-002). Otherwise (CLI, tests)
    the directory next to ``root``.
    """
    ordner = os.environ.get("LUIBUI_WERKZEUG_ORDNER")
    return Path(ordner) if ordner else root.parent
