"""Handlers for tests and operational self-checks. Not registered by default."""

import ctypes
import errno
import os
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from luibui_worker import sandbox
from luibui_worker.handlers import JobContext


def ok(ctx: JobContext) -> dict[str, Any]:
    (ctx.scratch / "work.txt").write_text("x")
    isolated = os.environ.get("LUIBUI_NETZ_ISOLIEREN") == "1"
    return {
        "env": sorted(os.environ),
        "scratch": str(ctx.scratch),
        "cwd": os.getcwd(),
        "isolation": isolation_report(ctx) if isolated else None,
    }


def _errno(func: Any) -> str:
    """'ok' if the call succeeds, else the errno name (EPERM …)."""
    try:
        func()
    except OSError as exc:
        return errno.errorcode.get(exc.errno or 0, str(exc.errno))
    return "ok"


def _sys(nr: int, *args: Any) -> Any:
    return lambda: sandbox._syscall(nr, *args)


SECCOMP_PROBES: dict[str, Any] = {
    # Each would succeed or fail with something other than EPERM without the filter.
    "unshare": lambda: os.unshare(0),  # type: ignore[attr-defined,unused-ignore]
    "setns": _sys(308, -1, 0),
    "keyctl": _sys(250, 0, -3, 0),  # KEYCTL_GET_KEYRING_ID, session keyring
    "ptrace": _sys(101, 0, 0, 0, 0),  # PTRACE_TRACEME
    "process_vm_readv": _sys(310, os.getpid(), None, 0, None, 0, 0),
    "perf_event_open": _sys(298, None, 0, -1, -1, 0),
    "bpf": _sys(321, 0, None, 0),
    "io_uring_setup": _sys(425, 1, None),
    "mount": _sys(165, None, b"/", None, ctypes.c_ulong(0), None),
    "netlink": lambda: socket.socket(sandbox.AF_NETLINK, socket.SOCK_RAW, 0).close(),
    "pdeathsig": lambda: sandbox._prctl(sandbox.PR_SET_PDEATHSIG, 0),
}


def _readable(path: str) -> bool:
    try:
        with open(path, "rb") as f:
            f.read(1)
    except OSError:
        return False
    return True


def _interfaces_up() -> list[str]:
    """Interfaces that are up, without netlink (the filter refuses it)."""
    names = [
        line.split(":", 1)[0].strip()
        for line in Path("/proc/net/dev").read_text().splitlines()[2:]
        if ":" in line
    ]
    return sandbox.interfaces_up(names)


def _netz() -> str:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(2)
        return _errno(lambda: s.connect(("192.0.2.1", 443)))  # TEST-NET-1


def isolation_report(ctx: JobContext) -> dict[str, Any]:
    """What a job could reach after isolation; ``pruefen`` says what is wrong with it."""
    werkzeug = os.environ.get("LUIBUI_WERKZEUG_ORDNER", "")
    eigene = {ctx.scratch.name, Path(werkzeug).name}
    try:
        fremde = sorted(set(os.listdir(ctx.scratch.parent)) - eigene)
    except PermissionError:
        fremde = []
    fremde_datei = ctx.payload.get("fremde_datei")
    status = sandbox._status()
    return {
        "eltern_environ_lesbar": [
            pid for pid in ctx.payload.get("eltern_pids", []) if _readable(f"/proc/{pid}/environ")
        ],
        "fremde_ordner_sichtbar": fremde,
        "fremde_datei_lesbar": bool(fremde_datei) and _readable(str(fremde_datei)),
        "nur_lesen_beschreibbar": [
            str(p)
            for p in sandbox.nur_lesen_aus_env()
            if p.is_dir() and not sandbox._not_writable(p)
        ],
        "netz": _netz(),
        "schnittstellen_aktiv": _interfaces_up(),
        "status": {
            k: status.get(k)
            for k in ("CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb", "NoNewPrivs", "Seccomp")
        },
        "verweigert": {name: _errno(probe) for name, probe in SECCOMP_PROBES.items()},
        "pid": os.getpid(),
    }


def pruefen(report: dict[str, Any] | None) -> list[str]:
    """Problems in an isolation report (empty: isolated as ADR-002 requires)."""
    if report is None:
        return ["keine Isolation"]
    probleme = []
    if report["eltern_environ_lesbar"]:
        probleme.append(f"Umgebung des Elternprozesses lesbar: {report['eltern_environ_lesbar']}")
    if report["fremde_ordner_sichtbar"] or report["fremde_datei_lesbar"]:
        probleme.append("fremde Prüfordner erreichbar")
    if report["nur_lesen_beschreibbar"]:
        probleme.append(f"beschreibbar: {report['nur_lesen_beschreibbar']}")
    if report["netz"] not in ("ENETUNREACH", "EHOSTUNREACH", "EPERM", "EACCES"):
        probleme.append(f"Netz: {report['netz']}")
    if report["schnittstellen_aktiv"]:
        probleme.append(f"aktive Schnittstellen: {report['schnittstellen_aktiv']}")
    st = report["status"]
    for key in ("CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb"):
        if int(st[key] or "1", 16) != 0:
            probleme.append(f"{key} = {st[key]}")
    if st["NoNewPrivs"] != "1" or st["Seccomp"] != "2":
        probleme.append("no_new_privs oder seccomp fehlt")
    erlaubt = [name for name, e in report["verweigert"].items() if e != "EPERM"]
    if erlaubt:
        probleme.append(f"nicht verweigert: {erlaubt}")
    if report["pid"] != 1:
        probleme.append("kein eigener PID-Namensraum")
    return probleme


def crash(ctx: JobContext) -> dict[str, Any]:
    """Leave files behind, then die hard, as a segfault in a parser would."""
    nested = ctx.scratch / "a" / "b"
    nested.mkdir(parents=True)
    (nested / "leftover.bin").write_bytes(b"\x00" * 1024)
    nested.chmod(0o500)
    sys.stdout.flush()
    os._exit(int(ctx.payload.get("exit_code", 139)))


def fail(ctx: JobContext) -> dict[str, Any]:
    (ctx.scratch / "partial").write_text("x")
    raise RuntimeError("package content that must not reach the database")


def hang(ctx: JobContext) -> dict[str, Any]:
    """Start a grandchild (like a scanner subprocess) and hang, so the timeout must kill both."""
    child = subprocess.Popen(["sleep", "300"])  # noqa: S607 - fixed test command
    (ctx.scratch / "grandchild.pid").write_text(str(child.pid))
    if pid_file := ctx.payload.get("pid_file"):
        with open(pid_file, "w") as f:
            f.write(str(child.pid))
    time.sleep(300)
    return {}


def entkommen(ctx: JobContext) -> dict[str, Any]:
    """Leave a process behind in its own session, then end normally (isolation check)."""
    subprocess.Popen(  # noqa: S603 - fixed test command
        ["sleep", str(ctx.payload.get("sekunden", 301))],  # noqa: S607
        start_new_session=True,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return {}


def progress(ctx: JobContext) -> dict[str, Any]:
    """Valid and hostile progress messages, then a flood, then a grandchild that tries the pipe."""
    if ctx.melden is None:
        return {"ohne_kanal": True}
    ctx.melden({"schritt": 1, "von": 2, "titel": "A – Dateien"})
    ctx.melden({"schritt": 9, "von": 2, "titel": "zu weit"})
    ctx.melden({"schritt": 2, "von": 2, "titel": "B\u202e\x1b[31m" + "x" * 500})
    ctx.melden({"schritt": 2, "von": 2, "titel": "C", "extra": "nein"})
    for _ in range(5000):  # more than the pipe buffer: the child must never block
        ctx.melden({"schritt": 2, "von": 2, "titel": "Flut"})
    zaehlen = (
        "import os\n"
        "def offen(fd):\n"
        "    try:\n        os.fstat(fd)\n    except OSError:\n        return False\n"
        "    return True\n"
        "print(sum(offen(fd) for fd in range(3, 1024)))"
    )
    enkel = subprocess.run(  # noqa: S603 - fixed test command
        [sys.executable, "-I", "-c", zaehlen], check=True, capture_output=True, text=True
    )
    return {"offene_fds_im_enkel": int(enkel.stdout)}


def net(ctx: JobContext) -> dict[str, Any]:
    """Report the active network interfaces and a connection attempt (isolation check)."""
    return {"interfaces_up": _interfaces_up(), "connect": _netz()}


SELFTEST_HANDLERS: dict[str, str] = {
    "selftest.net": "luibui_worker.selftest:net",
    "selftest.progress": "luibui_worker.selftest:progress",
    "selftest.ok": "luibui_worker.selftest:ok",
    "selftest.crash": "luibui_worker.selftest:crash",
    "selftest.fail": "luibui_worker.selftest:fail",
    "selftest.hang": "luibui_worker.selftest:hang",
}
