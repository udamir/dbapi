#!/bin/sh
set -eu
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export NODE_PATH="$PWD/../../../node_modules${NODE_PATH:+:$NODE_PATH}"
mkdir -p "$work/poc/liquibase/reverse"
cp -R ../../../tools "$work/"
mkdir -p "$work/lib"
cp ../../../lib/sql.mjs "$work/lib/"
cp -R ../generated ../*.cjs ../*.py ../render.sh "$work/poc/liquibase/"
cp *.cjs *.py "$work/poc/liquibase/reverse/"
(
  cd "$work/poc/liquibase/reverse"
  mkdir versions migrations generated
  node fixtures.cjs
  sh ../render.sh "$PWD/migrations" "$PWD/generated"
  node check.cjs
)
for group in versions migrations generated; do
  diff -ru "$group" "$work/poc/liquibase/reverse/$group"
done
echo 'Both reverse migrations and verification reports reproduced.'
