#!/usr/bin/env bash
# Menjalankan tes form PHP. Butuh MySQL XAMPP aktif.
set -u
cd "$(dirname "$0")/.."
PHP="${PHP:-C:/xampp/php/php.exe}"
MYSQL="${MYSQL:-C:/xampp/mysql/bin/mysql.exe}"

for db in katagonia katagonia_test; do
  "$MYSQL" -uroot -e "CREATE DATABASE IF NOT EXISTS $db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" || exit 1
  "$MYSQL" -uroot "$db" < server/database.sql || exit 1
done

for port in 8099 8098; do
  if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$port/"; then
    echo "Port $port sudah dipakai; hentikan proses itu dulu." >&2
    exit 1
  fi
done

# Folder session khusus tes (bukan server/sessions/), dihapus saat selesai.
SESS_DIR="$(cygpath -m "$PWD")/tests/.sessions"
rm -rf "$SESS_DIR"
mkdir -p "$SESS_DIR"
export KATAGONIA_SESSION_DIR="$SESS_DIR"

PIDS=()
cleanup() { for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null; done; rm -rf "$SESS_DIR"; }
trap cleanup EXIT

KATAGONIA_SESSION_MAX_SHORT=3 KATAGONIA_DB_NAME=katagonia_test "$PHP" -d display_errors=0 -S 127.0.0.1:8099 -t web >/dev/null 2>&1 &
PIDS+=($!)
KATAGONIA_DB_NAME=tidak_ada "$PHP" -d display_errors=0 -S 127.0.0.1:8098 -t web >/dev/null 2>&1 &
PIDS+=($!)

for port in 8099 8098; do
  ready=0
  for _ in $(seq 1 50); do
    if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$port/__ping"; then ready=1; break; fi
    sleep 0.2
  done
  if [ "$ready" != 1 ]; then
    echo "Server di port $port tidak siap." >&2
    exit 1
  fi
done

"$PHP" tests/web_test.php
status=$?
exit $status
