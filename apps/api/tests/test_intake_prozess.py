"""Unpacking and Git in a child process without secrets (security review 17.10., finding 4)."""

import io
import zipfile
from pathlib import Path

import pytest

from luibui_api import intake_prozess
from luibui_scan.intake.errors import Ablehnung, IntakeRejectedError


def _zip(tmp_path: Path, eintraege: dict[str, bytes]) -> Path:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, inhalt in eintraege.items():
            zf.writestr(name, inhalt)
    archiv = tmp_path / "paket.zip"
    archiv.write_bytes(buf.getvalue())
    return archiv


def test_child_environment_holds_no_secrets(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    for name in (
        "MASTER_KEY",
        "MASTER_KEYS_ALT",
        "DATABASE_URL",
        "REGISTER_SIGNING_KEY",
        "PAYPAL_SECRET",
    ):
        monkeypatch.setenv(name, "geheim")
    env = intake_prozess.kind_env(tmp_path)
    assert set(env) <= {"PATH", "HOME", "TMPDIR", "PYTHONDONTWRITEBYTECODE", "LANG", "LC_ALL", "TZ"}
    assert "geheim" not in env.values()


def test_archive_is_unpacked_in_the_child(tmp_path: Path) -> None:
    archiv = _zip(tmp_path, {"luibui.json": b"{}", "src/a.py": b"print(1)\n"})
    root = tmp_path / "root"
    root.mkdir()
    assert intake_prozess.extract_archive(archiv, root) == ["luibui.json", "src/a.py"]
    assert (root / "src" / "a.py").read_bytes() == b"print(1)\n"
    assert [p.name for p in tmp_path.iterdir() if p.name.startswith(".intake-")] == []


def test_rejection_keeps_reason_and_path(tmp_path: Path) -> None:
    archiv = _zip(tmp_path, {"../boese.txt": b"x"})
    root = tmp_path / "root"
    root.mkdir()
    with pytest.raises(IntakeRejectedError) as info:
        intake_prozess.extract_archive(archiv, root)
    assert info.value.grund is Ablehnung.PFAD_AUSSERHALB
    assert info.value.pfad == "../boese.txt"
    assert list(root.iterdir()) == []


def test_bad_git_url_is_a_value_error(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match=r"."):
        intake_prozess.clone_into("https://example.invalid/x.git", tmp_path / "r", tmp_path)


def test_crash_of_the_child_is_contained(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(intake_prozess, "MAX_ANTWORT_BYTES", -1)
    archiv = _zip(tmp_path, {"a.txt": b"x"})
    (tmp_path / "root").mkdir()
    with pytest.raises(intake_prozess.IntakeProzessError):
        intake_prozess.extract_archive(archiv, tmp_path / "root")


def test_timeout_kills_the_child(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(intake_prozess, "EXTRACT_TIMEOUT_SECONDS", 0.001)
    archiv = _zip(tmp_path, {"a.txt": b"x"})
    (tmp_path / "root").mkdir()
    with pytest.raises(intake_prozess.IntakeProzessError, match="Zeitlimit"):
        intake_prozess.extract_archive(archiv, tmp_path / "root")
