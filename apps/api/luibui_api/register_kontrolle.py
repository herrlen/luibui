"""Which register versions were signed in a time window, and does each one add up? (SEC-15)

After the hosting incident (MCP tokens leaked 27.10.–04.11.2026, REGISTER_SIGNING_KEY readable)
Len checks that nothing unknown was signed. Lists every version published in the window (Berlin
days, both inclusive) and, from all others, every version that does not add up, since a forger
with database access can choose ``published_at`` freely. Per version:

- signature: verifies with the public key (derived from REGISTER_SIGNING_KEY, or given),
- statement: package, version, archive hash and size, scan and previous version match the row,
  and the signed time matches ``published_at``,
- scan: exists, belongs to the same account, is finished, report hash, light and grade match,
- audit: there is a ``paket.veroeffentlicht`` entry by the owner at the same time.

A plausibility check, not a proof: whoever could write to the database could have written matching
rows too. The firmer check is the comparison with a backup from before the window (docs/restore.md).
Prints package names and versions (public register data), never account data.

    python -m luibui_api.register_kontrolle [--von 2026-10-27] [--bis 2026-11-04]
        [--oeffentlicher-schluessel <base64>]...
"""

import argparse
import base64
import binascii
import hashlib
import json
import sys
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from typing import Any, TextIO
from zoneinfo import ZoneInfo

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from luibui_api.models import AuditLog, Namespace, Package, PackageVersion, Scan
from luibui_api.settings import get_settings
from luibui_api.signatur import SignaturError, kanonisch, oeffentlicher_schluessel

BERLIN = ZoneInfo("Europe/Berlin")
VORFALL_VON = date(2026, 10, 27)
VORFALL_BIS = date(2026, 11, 4)
ZEIT_TOLERANZ = timedelta(minutes=5)
"""Between ``published_at`` (Python clock) and the audit entry (database clock, same commit)."""


@dataclass(slots=True)
class Befund:
    paket: str
    version: str
    veroeffentlicht_am: datetime
    im_zeitraum: bool
    zurueckgezogen: bool
    probleme: list[str] = field(default_factory=list)


def zeitraum(von: date, bis: date) -> tuple[datetime, datetime]:
    """Start of ``von`` and end of ``bis`` (exclusive) in Berlin time, as UTC."""
    start = datetime.combine(von, time(0), BERLIN)
    ende = datetime.combine(bis + timedelta(days=1), time(0), BERLIN)
    return start.astimezone(UTC), ende.astimezone(UTC)


def _schluessel(werte: list[str]) -> list[Ed25519PublicKey]:
    try:
        roh = [base64.b64decode(w, validate=True) for w in werte]
        return [Ed25519PublicKey.from_public_bytes(r) for r in roh]
    except (binascii.Error, ValueError):
        raise SignaturError("öffentlicher Schlüssel ungültig") from None


def _signatur_ok(schluessel: list[Ed25519PublicKey], v: PackageVersion) -> bool:
    for k in schluessel:
        try:
            k.verify(v.signature or b"", v.statement.encode())
        except InvalidSignature:
            continue
        return True
    return False


def _zeit(wert: Any) -> datetime | None:
    try:
        t = datetime.fromisoformat(str(wert))
    except ValueError:
        return None
    return t if t.tzinfo else None


def pruefen(db: Session, schluessel: list[Ed25519PublicKey], von: date, bis: date) -> list[Befund]:
    start, ende = zeitraum(von, bis)
    zeilen = db.execute(
        select(PackageVersion, Package, Namespace)
        .join(Package, Package.id == PackageVersion.package_id)
        .join(Namespace, Namespace.id == Package.namespace_id)
        .order_by(PackageVersion.published_at)
    ).all()
    befunde = []
    for v, p, ns in zeilen:
        b = Befund(
            paket=f"{ns.name}/{p.name}",
            version=v.version,
            veroeffentlicht_am=v.published_at,
            im_zeitraum=start <= v.published_at < ende,
            zurueckgezogen=v.yanked_at is not None,
        )
        b.probleme = _probleme(db, schluessel, v, b.paket)
        if b.im_zeitraum or b.probleme:
            befunde.append(b)
    return befunde


def _probleme(
    db: Session, schluessel: list[Ed25519PublicKey], v: PackageVersion, paket: str
) -> list[str]:
    probleme = []
    if not _signatur_ok(schluessel, v):
        probleme.append("Signatur passt zu keinem der Schlüssel")
    try:
        a = json.loads(v.statement)
    except ValueError:
        return [*probleme, "Aussage ist kein JSON"]
    if not isinstance(a, dict):
        return [*probleme, "Aussage ist kein Objekt"]
    erwartet: dict[str, Any] = {
        "paket": paket,
        "version": v.version,
        "archiv_sha256": v.archive_sha256,
        "archiv_bytes": v.archive_bytes,
        "scan_id": str(v.scan_id),
    }
    # Signed since S4-6 (migration 0010); older statements do not have them.
    for name, wert in (("vorversion", v.vorversion), ("aenderungen", v.aenderungen)):
        if name in a or wert not in (None, []):
            erwartet[name] = wert
    for name, wert in erwartet.items():
        if a.get(name) != wert:
            probleme.append(f"Aussage: {name} weicht ab")
    signiert_am = _zeit(a.get("veroeffentlicht_am"))
    if signiert_am is None or abs(signiert_am - v.published_at) > timedelta(seconds=2):
        probleme.append("Aussage: Zeitpunkt weicht von published_at ab")
    probleme += _scan_probleme(db, v, a)
    if not _audit_ok(db, v):
        probleme.append("kein passender Audit-Eintrag paket.veroeffentlicht")
    return probleme


def _scan_probleme(db: Session, v: PackageVersion, a: dict[str, Any]) -> list[str]:
    scan = db.get(Scan, v.scan_id)
    if scan is None:
        return ["Prüfung fehlt"]
    probleme = []
    if scan.owner_id != v.owner_id:
        probleme.append("Prüfung gehört einem anderen Konto")
    if scan.status != "fertig" or scan.report is None:
        probleme.append("Prüfung nicht fertig")
    elif a.get("bericht_sha256") != hashlib.sha256(kanonisch(scan.report)).hexdigest():
        probleme.append("Aussage: Bericht-Hash weicht ab")
    if scan.ampel_gesamt == "gesperrt":
        probleme.append("Prüfung ist gesperrt")
    if a.get("ampel") != scan.ampel_gesamt or a.get("note") != scan.note:
        probleme.append("Aussage: Ampel oder Note weicht ab")
    return probleme


def _audit_ok(db: Session, v: PackageVersion) -> bool:
    zeiten = db.scalars(
        select(AuditLog.created_at).where(
            AuditLog.action == "paket.veroeffentlicht",
            AuditLog.resource_id == v.id,
            AuditLog.actor_id == v.owner_id,
        )
    ).all()
    return any(abs(t - v.published_at) <= ZEIT_TOLERANZ for t in zeiten)


def ausgeben(befunde: list[Befund], von: date, bis: date, out: TextIO) -> None:
    im = [b for b in befunde if b.im_zeitraum]
    out.write(
        f"Register-Versionen veröffentlicht {von:%d.%m.%Y}–{bis:%d.%m.%Y} (Berlin): {len(im)}\n"
    )
    for b in im:
        _zeile(b, out)
    sonst = [b for b in befunde if not b.im_zeitraum]
    out.write(f"Auffällige Versionen außerhalb des Zeitraums: {len(sonst)}\n")
    for b in sonst:
        _zeile(b, out)


def _zeile(b: Befund, out: TextIO) -> None:
    zeit = b.veroeffentlicht_am.astimezone(BERLIN).strftime("%d.%m.%Y %H:%M:%S")
    markierung = " (zurückgezogen)" if b.zurueckgezogen else ""
    status = "stimmig" if not b.probleme else "AUFFÄLLIG"
    out.write(f"  {zeit}  {b.paket}@{b.version}{markierung}: {status}\n")
    for p in b.probleme:
        out.write(f"      - {p}\n")


def main(argv: list[str] | None = None, out: TextIO = sys.stdout) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m luibui_api.register_kontrolle",
        description="Listet Register-Versionen aus einem Zeitraum und prüft, ob Signatur, "
        "Aussage, Prüfung und Audit-Log zusammenpassen.",
    )
    parser.add_argument("--von", type=date.fromisoformat, default=VORFALL_VON)
    parser.add_argument("--bis", type=date.fromisoformat, default=VORFALL_BIS)
    parser.add_argument(
        "--oeffentlicher-schluessel",
        action="append",
        default=[],
        help="öffentlicher Ed25519-Schlüssel (Base64); mehrfach möglich. Ohne: aus "
        "REGISTER_SIGNING_KEY abgeleitet",
    )
    args = parser.parse_args(argv)
    if args.bis < args.von:
        parser.error("--bis liegt vor --von")
    try:
        schluessel = _schluessel(args.oeffentlicher_schluessel or [oeffentlicher_schluessel()])
    except SignaturError as exc:
        out.write(f"Kein öffentlicher Schlüssel: {exc}\n")
        return 2
    engine = create_engine(get_settings().database_url.get_secret_value())
    try:
        with Session(engine) as db:
            befunde = pruefen(db, schluessel, args.von, args.bis)
    finally:
        engine.dispose()
    ausgeben(befunde, args.von, args.bis, out)
    return 1 if any(b.probleme for b in befunde) else 0


if __name__ == "__main__":
    sys.exit(main())
