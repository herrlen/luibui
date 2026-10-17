"""The seccomp filter, checked by running it in a small BPF interpreter (no Linux needed)."""

import struct

import pytest

from luibui_worker import sandbox
from luibui_worker.sandbox import (
    AF_NETLINK,
    AUDIT_ARCH_X86_64,
    CLONE_NEWNET,
    CLONE_NEWUSER,
    DENIED_SYSCALLS,
    PR_SET_PDEATHSIG,
    RET_ALLOW,
    RET_ENOSYS,
    RET_EPERM,
    TIOCSTI,
)

AUDIT_ARCH_I386 = 0x40000003
SIGCHLD = 17
CLONE_THREAD_FLAGS = 0x003D0F00  # what glibc passes for pthread_create


def run_filter(nr: int, args: tuple[int, ...] = (), arch: int = AUDIT_ARCH_X86_64) -> int:
    data = struct.pack("<iIQ6Q", nr, arch, 0, *(list(args) + [0] * (6 - len(args))))
    prog = sandbox.seccomp_program()
    assert len(prog) < 4096
    pc, acc = 0, 0
    for _ in range(len(prog) + 1):
        code, jt, jf, k = prog[pc]
        if code == 0x20:  # ld [k]
            acc = struct.unpack_from("<I", data, k)[0]
            pc += 1
        elif code == 0x06:
            return k
        elif code in (0x15, 0x35, 0x45):
            hit = {0x15: acc == k, 0x35: acc >= k, 0x45: bool(acc & k)}[code]
            pc += 1 + (jt if hit else jf)
        else:
            raise AssertionError(f"unknown opcode {code:#x}")
        assert 0 <= pc < len(prog)
    raise AssertionError("filter does not terminate")


@pytest.mark.parametrize("name", sorted(DENIED_SYSCALLS))
def test_denied_calls_fail_with_eperm(name: str) -> None:
    assert run_filter(DENIED_SYSCALLS[name]) == RET_EPERM


@pytest.mark.parametrize(
    ("nr", "args"),
    [
        (0, ()),  # read
        (1, ()),  # write
        (257, ()),  # openat
        (59, ()),  # execve
        (61, ()),  # wait4
        (56, (SIGCHLD,)),  # clone as fork
        (56, (CLONE_THREAD_FLAGS,)),  # clone as thread
        (41, (2, 1)),  # socket(AF_INET, SOCK_STREAM)
        (41, (1, 1)),  # socket(AF_UNIX, …)
        (157, (38, 1)),  # prctl(PR_SET_NO_NEW_PRIVS)
        (16, (0, 0x5401)),  # ioctl(TCGETS)
        (317, ()),  # seccomp: may only add filters
        (444, ()),  # landlock: may only restrict further
    ],
)
def test_ordinary_calls_are_allowed(nr: int, args: tuple[int, ...]) -> None:
    assert run_filter(nr, args) == RET_ALLOW


def test_argument_checks() -> None:
    assert run_filter(56, (CLONE_NEWUSER | SIGCHLD,)) == RET_EPERM
    assert run_filter(56, (CLONE_NEWNET,)) == RET_EPERM
    assert run_filter(41, (AF_NETLINK, 3)) == RET_EPERM
    assert run_filter(157, (PR_SET_PDEATHSIG, 0)) == RET_EPERM
    assert run_filter(16, (0, TIOCSTI)) == RET_EPERM
    # clone3 hides its flags in memory: refuse it as unknown, libc falls back to clone
    assert run_filter(435) == RET_ENOSYS


def test_other_architectures_and_x32_are_refused() -> None:
    assert run_filter(0, arch=AUDIT_ARCH_I386) == RET_EPERM
    assert run_filter(0x40000000 + 0) == RET_EPERM


def test_parent_can_be_made_undumpable_only_on_linux() -> None:
    if not sandbox.is_linux():
        assert sandbox.make_undumpable() is False
        return
    try:
        assert sandbox.make_undumpable() is True
    finally:
        sandbox.set_dumpable(True)
