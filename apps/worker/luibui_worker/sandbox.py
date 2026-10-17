"""Isolation of the scanning child process (docs/adr/ADR-002-worker-isolation.md).

The child scans hostile packages. A bug in a parser or scanner must not give it the worker's
database credentials, other users' uploads, the shared rule files or the network. Layers, all
without root and without a setuid helper:

1. The worker parent is not dumpable (``PR_SET_DUMPABLE=0``): a process with the same UID can no
   longer read ``/proc/<pid>/environ`` or its memory.
2. The child enters new user, network, mount, PID, IPC and UTS namespaces and maps only its own
   UID/GID. Afterwards only a loopback interface exists (down).
3. Mounts (private mount namespace): a tiny tmpfs over the scratch root hides every other job's
   directory, only the job's own scratch and tool directory are bound back in, ``/rules`` and the
   other ``LUIBUI_NUR_LESEN`` paths become read-only, ``/tmp`` and ``/dev/shm`` are private.
4. Landlock, where the kernel offers it: read-only everywhere, writable only the two job
   directories and ``/dev``; the other scratch directories are not even readable.
   Mounts or Landlock must work, or the job does not run.
5. The job runs as PID 1 of the new PID namespace with ``PR_SET_PDEATHSIG=SIGKILL``: when it or
   the outer child ends, the kernel kills every process of the job, ``setsid`` or not.
6. All capabilities dropped (bounding, ambient, effective, permitted, inheritable),
   ``PR_SET_NO_NEW_PRIVS``, then a seccomp filter that refuses namespace, mount, tracing, kernel
   keyring, BPF, module and similar system calls and netlink sockets.

Every step fails closed: ``IsolationError``, and the job is not run.
"""

import contextlib
import ctypes
import errno
import fcntl
import os
import platform
import select
import signal
import socket
import struct
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# --- libc ---------------------------------------------------------------------------------------

_libc: ctypes.CDLL | None = None


def _c() -> ctypes.CDLL:
    global _libc
    if _libc is None:
        _libc = ctypes.CDLL(None, use_errno=True)
    return _libc


def _check(result: int, what: str) -> int:
    if result == -1:
        err = ctypes.get_errno()
        raise OSError(err, f"{what}: {os.strerror(err)}")
    return result


def _prctl(option: int, arg2: int = 0, arg3: int = 0, arg4: int = 0, arg5: int = 0) -> int:
    c = _c()
    args = (ctypes.c_ulong(a) for a in (arg2, arg3, arg4, arg5))
    return _check(c.prctl(ctypes.c_int(option), *args), f"prctl({option})")


def _syscall(nr: int, *args: Any) -> int:
    return _check(_c().syscall(ctypes.c_long(nr), *args), f"syscall({nr})")


PR_SET_PDEATHSIG = 1
PR_GET_DUMPABLE = 3
PR_SET_DUMPABLE = 4
PR_CAPBSET_DROP = 24
PR_SET_NO_NEW_PRIVS = 38
PR_CAP_AMBIENT = 47
PR_CAP_AMBIENT_CLEAR_ALL = 4

MS_RDONLY = 1
MS_NOSUID = 2
MS_NODEV = 4
MS_NOEXEC = 8
MS_REMOUNT = 32
MS_NOATIME = 1024
MS_NODIRATIME = 2048
MS_BIND = 4096
MS_REC = 16384
MS_PRIVATE = 1 << 18
MS_RELATIME = 1 << 21

# statvfs f_flag bits -> mount flags that are locked in a user namespace and must be kept
_LOCKED = (
    (2, MS_NOSUID),  # ST_NOSUID
    (4, MS_NODEV),  # ST_NODEV
    (8, MS_NOEXEC),  # ST_NOEXEC
    (1024, MS_NOATIME),  # ST_NOATIME
    (2048, MS_NODIRATIME),  # ST_NODIRATIME
    (4096, MS_RELATIME),  # ST_RELATIME
)
O_PATH = 0o10000000  # Linux; O_PATH is missing where mypy runs on macOS

CLONE_NEWTIME = 0x00000080
CLONE_NEWNS = 0x00020000
CLONE_NEWCGROUP = 0x02000000
CLONE_NEWUTS = 0x04000000
CLONE_NEWIPC = 0x08000000
CLONE_NEWUSER = 0x10000000
CLONE_NEWPID = 0x20000000
CLONE_NEWNET = 0x40000000
NS_FLAGS = (
    CLONE_NEWTIME
    | CLONE_NEWNS
    | CLONE_NEWCGROUP
    | CLONE_NEWUTS
    | CLONE_NEWIPC
    | CLONE_NEWUSER
    | CLONE_NEWPID
    | CLONE_NEWNET
)
UNSHARE_FLAGS = (
    CLONE_NEWUSER | CLONE_NEWNET | CLONE_NEWNS | CLONE_NEWPID | CLONE_NEWIPC | CLONE_NEWUTS
)


class IsolationError(Exception):
    """Isolation was required but could not be established. The message is content-free."""


def is_linux() -> bool:
    return sys.platform.startswith("linux")


# --- 1. parent ----------------------------------------------------------------------------------


def make_undumpable() -> bool:
    """Protect this process's environment and memory from processes with the same UID.

    Returns False where it is not possible (not Linux). Survives fork, reset by execve.
    """
    if not is_linux():
        return False
    _prctl(PR_SET_DUMPABLE, 0)
    return _prctl(PR_GET_DUMPABLE) == 0


def set_dumpable(value: bool) -> None:
    """Tests only: restore the default after ``make_undumpable``."""
    if is_linux():
        _prctl(PR_SET_DUMPABLE, int(value))


# --- 2. namespaces ------------------------------------------------------------------------------


def _write(path: str, text: str) -> None:
    with open(path, "w") as f:
        f.write(text)


def enter_namespaces() -> None:
    if not is_linux():
        raise IsolationError("nur unter Linux möglich")
    uid, gid = os.getuid(), os.getgid()
    try:
        os.unshare(UNSHARE_FLAGS)  # type: ignore[attr-defined,unused-ignore]
        _write("/proc/self/setgroups", "deny")
        _write("/proc/self/uid_map", f"{uid} {uid} 1")
        _write("/proc/self/gid_map", f"{gid} {gid} 1")
    except (OSError, AttributeError) as exc:
        raise IsolationError(f"Namensräume: {type(exc).__name__}") from None


SIOCGIFFLAGS = 0x8913
IFF_UP = 0x1


def interfaces_up(names: list[str] | None = None) -> list[str]:
    """Names of network interfaces that are up (in this network namespace)."""
    up = []
    if names is None:
        names = [name for _, name in socket.if_nameindex()]
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        for name in names:
            ifreq = struct.pack("16sH14x", name.encode()[:15], 0)
            flags = struct.unpack("16sH14x", fcntl.ioctl(s.fileno(), SIOCGIFFLAGS, ifreq))[1]
            if flags & IFF_UP:
                up.append(name)
    return up


def check_network() -> None:
    """Fail unless no interface but loopback could carry traffic.

    A fresh network namespace may contain fallback tunnel devices (tunl0, sit0 …) if their kernel
    modules are loaded; they are down, have no address and no route, so they do not count.
    """
    try:
        names = {name for _, name in socket.if_nameindex()}
        up = set(interfaces_up())
    except OSError as exc:
        raise IsolationError(f"Netz: {type(exc).__name__}") from None
    if "lo" not in names or up - {"lo"}:
        raise IsolationError("Netzwerkschnittstellen vorhanden")


# --- 3. mounts ----------------------------------------------------------------------------------


def _mount(source: str | None, target: str, fstype: str | None, flags: int, data: str = "") -> None:
    c = _c()
    r = c.mount(
        source.encode() if source else None,
        target.encode(),
        fstype.encode() if fstype else None,
        ctypes.c_ulong(flags),
        data.encode() if data else None,
    )
    _check(r, "mount")


def _locked_flags(path: str) -> int:
    f = os.statvfs(path).f_flag
    return sum(ms for st, ms in _LOCKED if f & st)


def _bind_readonly(path: str) -> None:
    _mount(path, path, None, MS_BIND | MS_REC)
    _mount(None, path, None, MS_BIND | MS_REMOUNT | MS_RDONLY | _locked_flags(path))


def isolate_mounts(scratch: Path, werkzeug: Path | None, nur_lesen: list[Path]) -> None:
    """Hide everything under the scratch root but the job's own directories; read-only rules.

    Raises OSError if the host refuses mounts (e.g. an AppArmor profile); nothing visible to the
    job has changed then except possibly the read-only and private mounts, which only add safety.
    """
    _mount(None, "/", None, MS_REC | MS_PRIVATE)
    root = scratch.parent
    eigene = [p for p in (scratch, werkzeug) if p is not None]
    if any(p.parent != root for p in eigene):
        raise OSError(errno.EINVAL, "Werkzeugordner nicht neben dem Prüfordner")
    fds = [os.open(p, O_PATH | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC) for p in eigene]
    try:
        _mount("tmpfs", str(root), "tmpfs", MS_NOSUID | MS_NODEV | MS_NOEXEC, "size=64k,mode=0700")
        try:
            for p, fd in zip(eigene, fds, strict=True):
                os.mkdir(p, 0o700)
                _mount(f"/proc/self/fd/{fd}", str(p), None, MS_BIND | MS_REC)
        except OSError:
            with contextlib.suppress(OSError):
                _check(_c().umount2(str(root).encode(), ctypes.c_int(2)), "umount2")  # MNT_DETACH
            raise
    finally:
        for fd in fds:
            os.close(fd)
    os.chdir(scratch)
    for p in nur_lesen:
        if p.is_dir():
            _bind_readonly(str(p))
    for privat, size in (("/tmp", "16m"), ("/dev/shm", "16m")):  # noqa: S108 - private tmpfs
        if os.path.isdir(privat) and not any(e.is_relative_to(privat) for e in eigene):
            _mount("tmpfs", privat, "tmpfs", MS_NOSUID | MS_NODEV, f"size={size},mode=1777")


def mount_proc() -> bool:
    """A /proc that shows only the job's processes. Docker's masked /proc paths forbid it in
    a user namespace; then the old /proc stays and the undumpable parent protects its data."""
    try:
        _mount("proc", "/proc", "proc", MS_NOSUID | MS_NODEV | MS_NOEXEC)
    except OSError:
        return False
    return True


# --- 4. Landlock --------------------------------------------------------------------------------

SYS_LANDLOCK_CREATE_RULESET = 444
SYS_LANDLOCK_ADD_RULE = 445
SYS_LANDLOCK_RESTRICT_SELF = 446
LANDLOCK_CREATE_RULESET_VERSION = 1
LANDLOCK_RULE_PATH_BENEATH = 1

LL_EXECUTE = 1 << 0
LL_WRITE_FILE = 1 << 1
LL_READ_FILE = 1 << 2
LL_READ_DIR = 1 << 3
LL_REFER = 1 << 13
LL_TRUNCATE = 1 << 14
LL_FILE_ONLY = LL_EXECUTE | LL_WRITE_FILE | LL_READ_FILE | LL_TRUNCATE
LL_READ = LL_EXECUTE | LL_READ_FILE | LL_READ_DIR


def landlock_abi() -> int:
    if not is_linux() or platform.machine() not in ("x86_64", "aarch64"):
        return 0
    try:
        return _syscall(SYS_LANDLOCK_CREATE_RULESET, None, ctypes.c_size_t(0), ctypes.c_uint32(1))
    except OSError:
        return 0


def _landlock_handled(abi: int) -> int:
    handled = (1 << 13) - 1  # ABI 1: EXECUTE … MAKE_SYM
    if abi >= 2:
        handled |= LL_REFER
    if abi >= 3:
        handled |= LL_TRUNCATE
    return handled


def landlock(scratch: Path, werkzeug: Path | None, abi: int) -> None:
    """Read-only everywhere except the job's directories and /dev; the scratch root unreadable.

    Landlock rules grant access to whole hierarchies, so the scratch root itself gets no rule:
    on the way from / down to it, every sibling is granted read access, the root is not.
    """
    handled = _landlock_handled(abi)
    attr = struct.pack("Q", handled)
    buf = ctypes.create_string_buffer(attr, len(attr))
    ruleset = _syscall(SYS_LANDLOCK_CREATE_RULESET, buf, ctypes.c_size_t(len(attr)), 0)
    try:

        def allow(path: Path, access: int) -> None:
            try:
                fd = os.open(path, O_PATH | os.O_CLOEXEC)
            except OSError:
                return  # dangling symlink, vanished entry: nothing to grant
            try:
                if not os.path.isdir(f"/proc/self/fd/{fd}"):
                    access &= LL_FILE_ONLY
                rule = struct.pack("=Qi", access & handled, fd)
                rbuf = ctypes.create_string_buffer(rule, len(rule))
                _syscall(SYS_LANDLOCK_ADD_RULE, ruleset, LANDLOCK_RULE_PATH_BENEATH, rbuf, 0)
            finally:
                os.close(fd)

        hidden = scratch.parent.resolve()
        current = Path("/")
        for part in hidden.parts[1:]:
            for entry in os.scandir(current):
                if entry.name == part:
                    continue
                # A sibling may be a symlink into (or above) the hidden directory.
                ziel = Path(os.path.realpath(current / entry.name))
                if ziel.is_relative_to(hidden) or hidden.is_relative_to(ziel):
                    continue
                allow(ziel, LL_READ)
            current = current / part
        allow(Path("/dev"), LL_READ | LL_WRITE_FILE | LL_TRUNCATE)
        for p in (scratch, werkzeug):
            if p is not None:
                allow(p, handled)
        _prctl(PR_SET_NO_NEW_PRIVS, 1)
        _syscall(SYS_LANDLOCK_RESTRICT_SELF, ruleset, 0)
    finally:
        os.close(ruleset)


# --- 6. capabilities, no_new_privs, seccomp -----------------------------------------------------

SYS_CAPSET = 126
_LINUX_CAPABILITY_VERSION_3 = 0x20080522


def drop_capabilities() -> None:
    last = int(Path("/proc/sys/kernel/cap_last_cap").read_text())
    for cap in range(last + 1):
        _prctl(PR_CAPBSET_DROP, cap)
    _prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_CLEAR_ALL)
    header = ctypes.create_string_buffer(struct.pack("Ii", _LINUX_CAPABILITY_VERSION_3, 0), 8)
    data = ctypes.create_string_buffer(bytes(24), 24)
    _syscall(SYS_CAPSET, header, data)


# x86_64 system call numbers (arch/x86/entry/syscalls/syscall_64.tbl)
DENIED_SYSCALLS: dict[str, int] = {
    "ptrace": 101,
    "syslog": 103,
    "uselib": 134,
    "vhangup": 153,
    "pivot_root": 155,
    "adjtimex": 159,
    "chroot": 161,
    "acct": 163,
    "settimeofday": 164,
    "mount": 165,
    "umount2": 166,
    "swapon": 167,
    "swapoff": 168,
    "reboot": 169,
    "sethostname": 170,
    "setdomainname": 171,
    "iopl": 172,
    "ioperm": 173,
    "init_module": 175,
    "delete_module": 176,
    "quotactl": 179,
    "lookup_dcookie": 212,
    "clock_settime": 227,
    "kexec_load": 246,
    "add_key": 248,
    "request_key": 249,
    "keyctl": 250,
    "unshare": 272,
    "perf_event_open": 298,
    "name_to_handle_at": 303,
    "open_by_handle_at": 304,
    "clock_adjtime": 305,
    "setns": 308,
    "process_vm_readv": 310,
    "process_vm_writev": 311,
    "finit_module": 313,
    "kexec_file_load": 320,
    "bpf": 321,
    "userfaultfd": 323,
    "io_uring_setup": 425,
    "io_uring_enter": 426,
    "io_uring_register": 427,
    "open_tree": 428,
    "move_mount": 429,
    "fsopen": 430,
    "fsconfig": 431,
    "fsmount": 432,
    "fspick": 433,
    "pidfd_getfd": 438,
    "process_madvise": 440,
    "mount_setattr": 442,
    "quotactl_fd": 443,
}
SYS_IOCTL = 16
SYS_SOCKET = 41
SYS_CLONE = 56
SYS_PRCTL = 157
SYS_SECCOMP = 317
SYS_CLONE3 = 435
AF_NETLINK = 16
TIOCSTI = 0x5412
TIOCLINUX = 0x541C

AUDIT_ARCH_X86_64 = 0xC000003E
_X32_BIT = 0x40000000
_LD_ABS_W = 0x20
_JEQ = 0x15
_JGE = 0x35
_JSET = 0x45
_RET = 0x06
RET_ALLOW = 0x7FFF0000
RET_EPERM = 0x00050000 | errno.EPERM
RET_ENOSYS = 0x00050000 | errno.ENOSYS
_OFF_NR, _OFF_ARCH = 0, 4


def _arg(i: int) -> int:
    return 16 + 8 * i  # low 32 bits on little-endian


def seccomp_program() -> list[tuple[int, int, int, int]]:
    """The BPF filter as (code, jt, jf, k). Denied calls fail with EPERM, they do not kill:
    a scanner that probes a feature gets an error it already handles."""
    prog: list[tuple[int, int, int, int]] = []

    def ld(off: int) -> None:
        prog.append((_LD_ABS_W, 0, 0, off))

    def ret(k: int) -> None:
        prog.append((_RET, 0, 0, k))

    def block(nr: int, body: list[tuple[int, int, int, int]]) -> None:
        """If the call is ``nr``: run ``body`` (which always returns), else skip it."""
        prog.append((_JEQ, 0, len(body), nr))
        prog.extend(body)

    def deny_if(arg: int, op: int, value: int) -> list[tuple[int, int, int, int]]:
        return [
            (_LD_ABS_W, 0, 0, _arg(arg)),
            (op, 0, 1, value),
            (_RET, 0, 0, RET_EPERM),
            (_RET, 0, 0, RET_ALLOW),
        ]

    ld(_OFF_ARCH)
    prog.append((_JEQ, 1, 0, AUDIT_ARCH_X86_64))
    ret(RET_EPERM)  # i386 (int 0x80) and anything else
    ld(_OFF_NR)
    prog.append((_JGE, 0, 1, _X32_BIT))
    ret(RET_EPERM)  # x32 ABI
    for nr in sorted(DENIED_SYSCALLS.values()):
        block(nr, [(_RET, 0, 0, RET_EPERM)])
    block(SYS_CLONE3, [(_RET, 0, 0, RET_ENOSYS)])  # flags live in memory; libc falls back to clone
    block(SYS_CLONE, deny_if(0, _JSET, NS_FLAGS))
    block(SYS_SOCKET, deny_if(0, _JEQ, AF_NETLINK))
    block(SYS_PRCTL, deny_if(0, _JEQ, PR_SET_PDEATHSIG))
    ioctl_body = [
        (_LD_ABS_W, 0, 0, _arg(1)),
        (_JEQ, 1, 0, TIOCSTI),
        (_JEQ, 0, 1, TIOCLINUX),
        (_RET, 0, 0, RET_EPERM),
        (_RET, 0, 0, RET_ALLOW),
    ]
    block(SYS_IOCTL, ioctl_body)
    ret(RET_ALLOW)
    return prog


class _SockFilter(ctypes.Structure):
    _fields_ = [
        ("code", ctypes.c_uint16),
        ("jt", ctypes.c_uint8),
        ("jf", ctypes.c_uint8),
        ("k", ctypes.c_uint32),
    ]


class _SockFprog(ctypes.Structure):
    _fields_ = [("len", ctypes.c_ushort), ("filter", ctypes.POINTER(_SockFilter))]


SECCOMP_SET_MODE_FILTER = 1
SECCOMP_FILTER_FLAG_TSYNC = 1


def install_seccomp() -> None:
    if platform.machine() != "x86_64":
        raise IsolationError("seccomp-Filter nur für x86_64")
    prog = seccomp_program()
    filters = (_SockFilter * len(prog))(*(_SockFilter(*ins) for ins in prog))
    fprog = _SockFprog(len(prog), filters)
    _prctl(PR_SET_NO_NEW_PRIVS, 1)
    _syscall(
        SYS_SECCOMP,
        ctypes.c_uint(SECCOMP_SET_MODE_FILTER),
        ctypes.c_uint(SECCOMP_FILTER_FLAG_TSYNC),
        ctypes.byref(fprog),
    )


# --- 5. PID namespace ---------------------------------------------------------------------------


def _status() -> dict[str, str]:
    out = {}
    for line in Path("/proc/self/status").read_text().splitlines():
        key, _, value = line.partition(":")
        out[key] = value.strip()
    return out


def run_as_pid1() -> None:
    """Fork into the new PID namespace. Returns only in the child (PID 1 there).

    The outer process waits, then exits with the job's status. When PID 1 of a PID namespace
    exits, the kernel kills every other process in it; ``PR_SET_PDEATHSIG`` kills PID 1 when the
    outer process is killed by the runner.
    """
    lesen, schreiben = os.pipe()
    pid = os.fork()
    if pid:
        os.close(lesen)
        with contextlib.suppress(OSError, IsolationError):
            harden()  # the waiting process needs nothing either
        while True:
            try:
                _, status = os.waitpid(pid, 0)
                break
            except InterruptedError:
                continue
        os.close(schreiben)
        code = os.waitstatus_to_exitcode(status)
        os._exit(code if code >= 0 else 128 - code)
    os.close(schreiben)
    _prctl(PR_SET_PDEATHSIG, signal.SIGKILL)
    # The outer process may have died before PDEATHSIG was set: then the pipe is at EOF.
    gestorben = bool(select.select([lesen], [], [], 0)[0])
    os.close(lesen)
    if gestorben:
        os._exit(1)


# --- all together -------------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class Isolation:
    mounts: bool
    landlock: bool
    proc: bool


def harden() -> None:
    drop_capabilities()
    _prctl(PR_SET_NO_NEW_PRIVS, 1)
    install_seccomp()


def _not_writable(path: Path) -> bool:
    probe = path / f".luibui-schreibprobe-{os.getpid()}"
    try:
        fd = os.open(probe, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except OSError:
        return True
    os.close(fd)
    with contextlib.suppress(OSError):
        os.unlink(probe)
    return False


def verify(scratch: Path, werkzeug: Path | None, nur_lesen: list[Path]) -> None:
    """Check what the job can see after isolation; raise if anything is off."""
    st = _status()
    for key in ("CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb"):
        if int(st.get(key, "1"), 16) != 0:
            raise IsolationError(f"Capabilities: {key}")
    if st.get("NoNewPrivs") != "1" or st.get("Seccomp") != "2":
        raise IsolationError("seccomp")
    eigene = {p.name for p in (scratch, werkzeug) if p is not None}
    try:
        sichtbar = set(os.listdir(scratch.parent))
    except PermissionError:
        sichtbar = set()
    if sichtbar - eigene:
        raise IsolationError("fremde Prüfordner sichtbar")
    for p in nur_lesen:
        if p.is_dir() and not _not_writable(p):
            raise IsolationError("Regelordner beschreibbar")


def nur_lesen_aus_env() -> list[Path]:
    value = os.environ.get("LUIBUI_NUR_LESEN", "/rules")
    return [Path(p) for p in value.split(os.pathsep) if p]


def isolate(scratch: Path, werkzeug: Path | None = None) -> Isolation:
    """Isolate this process for one job (see module docstring). Returns in PID 1 of the job."""
    nur_lesen = nur_lesen_aus_env()
    enter_namespaces()
    check_network()
    try:
        isolate_mounts(scratch, werkzeug, nur_lesen)
        mounts = True
    except OSError:
        mounts = False
    abi = landlock_abi()
    if not mounts and abi < 1:
        raise IsolationError("weder Mount-Namensraum noch Landlock")
    try:
        run_as_pid1()
    except OSError as exc:
        raise IsolationError(f"PID-Namensraum: {type(exc).__name__}") from None
    proc = mount_proc()
    ll = False
    try:
        if abi >= 1:
            try:
                landlock(scratch, werkzeug, abi)
                ll = True
            except OSError:
                if not mounts:
                    raise
        harden()
    except OSError as exc:
        raise IsolationError(f"Härtung: {type(exc).__name__}") from None
    verify(scratch, werkzeug, nur_lesen)
    return Isolation(mounts=mounts, landlock=ll, proc=proc)
