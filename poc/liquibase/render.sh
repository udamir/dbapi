#!/bin/sh
set -eu
cd "$(dirname "$0")"
out=${2:-generated}
mkdir -p "$out"
out=$(cd "$out" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R "${1:-migrations}" "$work/input"
cd "$work/input"
for db in postgresql clickhouse; do
  "${JAVA:-java}" -cp "${LB_CP:?Set LB_CP to the absolute Liquibase jar directory ending in /*}" liquibase.integration.commandline.LiquibaseCommandLine \
    --url="offline:$db?changeLogFile=$work/$db.csv" --changelog-file=root.yaml update-sql --context-filter=prod > "$work/$db.raw"
  sed -n '/^-- Changeset /,$p' "$work/$db.raw" > "$work/$db.sql"
  grep -q '^-- Changeset ' "$work/$db.sql" || { echo "No $db changesets. Check driver and dbms filter." >&2; exit 1; }
done
cp "$work"/*.sql "$out/"
