#!/usr/bin/env bash
# Menjalankan tes API. Butuh MySQL XAMPP aktif.
set -u
cd "$(dirname "$0")/.."
PHP="${PHP:-C:/xampp/php/php.exe}"
MYSQL="${MYSQL:-C:/xampp/mysql/bin/mysql.exe}"

for db in katagonia katagonia_test; do
  "$MYSQL" -uroot -e "CREATE DATABASE IF NOT EXISTS $db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" || exit 1
  "$MYSQL" -uroot "$db" < server/database.sql || exit 1
done

PIDS=()
cleanup() { for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null; done; }
trap cleanup EXIT

KATAGONIA_DB_NAME=katagonia_test "$PHP" -S 127.0.0.1:8099 -t web >/dev/null 2>&1 &
PIDS+=($!)
KATAGONIA_DB_NAME=tidak_ada "$PHP" -S 127.0.0.1:8098 -t web >/dev/null 2>&1 &
PIDS+=($!)

for port in 8099 8098; do
  for _ in $(seq 1 50); do
    curl -s -o /dev/null "http://127.0.0.1:$port/api/me.php" && break
    sleep 0.2
  done
done

"$PHP" tests/api_test.php
status=$?
exit $status
