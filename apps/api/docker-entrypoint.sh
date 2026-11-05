#!/bin/sh
# Run migrations, then start the API. Single instance on purpose (see docs/threat-model.md T22).
#
# Client IP: uvicorn takes it from X-Forwarded-For only if the direct peer is in FORWARDED_ALLOW_IPS
# (on mittwald the cluster network 100.121.0.0/16: ingress and our own containers). The access log is
# off by default, because with real client IPs it would hold personal data (ENTWICKLERREGELN A11);
# LUIBUI_ACCESS_LOG=1 switches it on for a short check.
set -eu
alembic -c /app/api/alembic.ini upgrade head
# Worker and ops roles (ADR-003): LOGIN and password from WORKER_DB_PASSWORD / OPS_DB_PASSWORD.
# Not fatal: the site stays up, a worker with a wrong password fails visibly in its own log.
python -m luibui_api.db_rollen || echo "warning: database roles not updated" >&2
# MASTER_KEY change (SEC-14, docs/restore.md): while MASTER_KEY_OLD is set, re-wrap every stored key
# before serving. Idempotent, one transaction. Fatal on purpose: with a value that opens with neither
# key the API must not start (nothing was changed, MASTER_KEY_OLD still opens everything).
if [ -n "${MASTER_KEY_OLD:-}" ]; then
  python -m luibui_api.schluesselwechsel
fi
ACCESS_LOG="--no-access-log"
[ "${LUIBUI_ACCESS_LOG:-0}" = "1" ] && ACCESS_LOG="--access-log"
exec uvicorn --factory luibui_api.main:create_app --host 0.0.0.0 --port 8000 --no-server-header \
  --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}" "$ACCESS_LOG"
