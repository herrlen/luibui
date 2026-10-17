"""Child-process runner, without a database."""

import json
import os
import time
import uuid
from pathlib import Path

import pytest

from luibui_worker import sandbox
from luibui_worker.runner import Outcome, RunResult, run_in_child
from luibui_worker.selftest import pruefen


def _run(tmp_path: Path, kind: str, timeout: float = 20, **payload: object) -> RunResult:
    scratch = tmp_path / str(uuid.uuid4())
    scratch.mkdir()
    return run_in_child(
        handler=f"luibui_worker.selftest:{kind}",
        job_id="j",
        kind=kind,
        payload=dict(payload),
        scratch=scratch,
        timeout=timeout,
        kill_grace=1.0,
    )


def test_ok_returns_result_and_runs_with_empty_env(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://secret")
    monkeypatch.setenv("MASTER_KEY", "secret")
    result = _run(tmp_path, "ok")
    assert result.outcome is Outcome.OK
    assert result.result is not None
    env = set(result.result["env"])
    assert "DATABASE_URL" not in env
    assert "MASTER_KEY" not in env
    # LC_CTYPE is set by Python's locale coercion (PEP 538), __CF_* by macOS itself.
    allowed = {"PATH", "HOME", "TMPDIR", "PYTHONDONTWRITEBYTECODE", "LANG", "LC_ALL", "TZ"}
    allowed |= {"LUIBUI_RULES_DIR", "LUIBUI_GITLEAKS", "LUIBUI_OSV_SCANNER", "LUIBUI_OSV_DB"}
    allowed |= {"LUIBUI_OPENGREP", "LUIBUI_OPENGREP_CACHE", "LUIBUI_NETZ_ISOLIEREN"}
    allowed |= {"LUIBUI_PRESIDIO_PYTHON", "LUIBUI_YARA", "LUIBUI_NUR_LESEN"}
    allowed |= {"LUIBUI_WERKZEUG_ORDNER", "LUIBUI_MALWARE_DB"}
    allowed |= {"LC_CTYPE", "__CF_USER_TEXT_ENCODING"}
    assert env <= allowed
    assert Path(result.result["cwd"]).resolve() == Path(result.result["scratch"]).resolve()
    assert result.result["isolation"] is None


def test_tool_directory_is_private_and_removed(tmp_path: Path) -> None:
    result = _run(tmp_path, "ok")
    assert result.outcome is Outcome.OK and result.result is not None
    scratch = Path(result.result["scratch"])
    assert sorted(p.name for p in tmp_path.iterdir()) == [scratch.name]  # .werkzeug is gone


def test_exception_is_reported_without_message(tmp_path: Path) -> None:
    result = _run(tmp_path, "fail")
    assert result.outcome is Outcome.FAILED
    assert result.error is not None
    assert "RuntimeError" in result.error
    assert "package content" not in result.error


def test_hard_crash_is_detected(tmp_path: Path) -> None:
    result = _run(tmp_path, "crash", exit_code=139)
    assert result.outcome is Outcome.CRASHED
    assert "139" in (result.error or "")


def test_timeout_kills_the_whole_process_group(tmp_path: Path) -> None:
    pid_file = tmp_path / "grandchild.pid"
    result = _run(tmp_path, "hang", timeout=2, pid_file=str(pid_file))
    assert result.outcome is Outcome.TIMEOUT
    grandchild = int(pid_file.read_text())
    with pytest.raises(ProcessLookupError):
        os.kill(grandchild, 0)


def test_request_reaches_child_as_json(tmp_path: Path) -> None:
    # payload with characters that would break naive quoting
    result = _run(tmp_path, "ok", note="'; rm -rf / #\"")
    assert result.outcome is Outcome.OK
    json.dumps(result.result)


ISOLATION_REQUIRED = os.environ.get("LUIBUI_TEST_ISOLATION_PFLICHT") == "1"
"""Set in the worker image (scripts/isolation-test.sh): there isolation must work."""


def _isolated(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, kind: str, **payload: object
) -> RunResult:
    """Run with LUIBUI_NETZ_ISOLIEREN=1; skip-free: either isolated, or refused (fail closed)."""
    monkeypatch.setenv("LUIBUI_NETZ_ISOLIEREN", "1")
    try:
        result = _run(tmp_path, kind, **payload)
    finally:
        sandbox.set_dumpable(True)
    if result.outcome is not Outcome.OK:
        assert result.outcome is Outcome.FAILED
        assert result.error is not None and "Isolation nicht möglich" in result.error
        assert not ISOLATION_REQUIRED, result.error
    return result


def test_required_isolation_is_real_or_fails_closed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """With LUIBUI_NETZ_ISOLIEREN=1 a job either runs isolated or does not run at all.

    Which one depends on the host (mittwald and the worker image: isolated; macOS, Docker's
    default seccomp profile, hosts that forbid user namespaces: refused).
    """
    result = _isolated(tmp_path, monkeypatch, "net")
    if result.outcome is Outcome.OK:
        assert result.result == {"interfaces_up": [], "connect": "ENETUNREACH"}


def test_isolated_job_reaches_neither_parent_nor_other_jobs(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """ADR-002: environment of the parent, other scratch directories, read-only rules, network,
    capabilities and the seccomp filter, all from inside a real job."""
    fremd = tmp_path / str(uuid.uuid4())
    fremd.mkdir()
    (fremd / "upload.txt").write_text("fremd")
    regeln = tmp_path / "rules"
    regeln.mkdir()
    monkeypatch.setenv("LUIBUI_NUR_LESEN", str(regeln))
    result = _isolated(
        tmp_path,
        monkeypatch,
        "ok",
        eltern_pids=[os.getpid()],
        fremde_datei=str(fremd / "upload.txt"),
    )
    if result.outcome is Outcome.OK:
        assert result.result is not None
        report = result.result["isolation"]
        assert pruefen(report) == []
        assert report["eltern_environ_lesbar"] == []
        assert report["fremde_ordner_sichtbar"] == [] and report["fremde_datei_lesbar"] is False
        assert report["nur_lesen_beschreibbar"] == []
        assert set(report["verweigert"].values()) == {"EPERM"}
        assert list(regeln.iterdir()) == []
        assert (fremd / "upload.txt").read_text() == "fremd"


def _prozesse_mit(argv: bytes) -> list[int]:
    found = []
    for entry in Path("/proc").iterdir():
        if entry.name.isdigit():
            try:
                if (entry / "cmdline").read_bytes() == argv:
                    found.append(int(entry.name))
            except OSError:
                continue
    return found


def test_isolated_job_leaves_no_process_behind(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A process in its own session (setsid) dies with the job: PID namespace."""
    sekunden = 300 + os.getpid() % 1000
    result = _isolated(tmp_path, monkeypatch, "entkommen", sekunden=sekunden)
    if result.outcome is Outcome.OK:
        argv = f"sleep\0{sekunden}\0".encode()
        for _ in range(50):
            if not _prozesse_mit(argv):
                break
            time.sleep(0.1)
        assert _prozesse_mit(argv) == []


def test_progress_reaches_the_parent_checked_and_never_blocks(tmp_path: Path) -> None:
    scratch = tmp_path / "s"
    scratch.mkdir()
    gemeldet: list[dict[str, object]] = []
    result = run_in_child(
        handler="luibui_worker.selftest:progress",
        job_id="j",
        kind="progress",
        payload={},
        scratch=scratch,
        timeout=20,
        kill_grace=1.0,
        fortschritt=gemeldet.append,
    )
    assert result.outcome is Outcome.OK
    assert result.result == {"offene_fds_im_enkel": 0}  # scanners never inherit the pipe
    assert gemeldet[0] == {"schritt": 1, "von": 2, "titel": "A – Dateien"}
    titel = str(gemeldet[1]["titel"])
    assert len(titel) == 80 and "\x1b" not in titel and "‮" not in titel
    assert all(m["titel"] in ("Flut",) for m in gemeldet[2:])
    assert len(gemeldet) <= 200  # the rest is drained, not passed on


def test_progress_without_a_listener_is_harmless(tmp_path: Path) -> None:
    result = _run(tmp_path, "progress")
    assert result.outcome is Outcome.OK and result.result == {"offene_fds_im_enkel": 0}
