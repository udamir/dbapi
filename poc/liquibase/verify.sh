#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Verify a fresh copy. A failed check must leave the published snapshots intact.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/poc/liquibase"
cp -R ../../tools "$work/"
mkdir -p "$work/lib"
cp ../../lib/sql.mjs "$work/lib/"
cp -R migrations *.cjs *.py render.sh "$work/poc/liquibase/"
export NODE_PATH="$PWD/../../node_modules${NODE_PATH:+:$NODE_PATH}"
(
  cd "$work/poc/liquibase"
  sh render.sh
  node convert.cjs
  node test.cjs
)
diff -ru generated "$work/poc/liquibase/generated"
echo 'All plans, DBAPI snapshots and reports reproduced.'
