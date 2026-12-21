# Liquibase to DBAPI • PostgreSQL and ClickHouse

[Reverse conversion and round-trip tests](reverse/README.md) · [Findings and proposed fixes](GAPS.md) · [DBAPI specification](../../SPEC.md) · [Migration research](../../analytics/migrations/README.md)

This PoC converts a [shared changelog](migrations/root.yaml) into two **physical schema snapshots** under DBAPI `0.1.0`. It targets the final state of the `sales` namespace on an empty database with the `prod` context. It deliberately publishes no application operations. Each report marks the result incomplete.

| Target | Migrations | Rendered plan | Converted declarations | Review items |
|---|---|---|---|---|
| PostgreSQL 17.5 | [YAML](migrations/pg.yaml) and [formatted SQL](migrations/pg.sql) | [4 changesets](generated/postgresql.sql) | [DBAPI](generated/postgresql.dbapi.yaml) | [4 items](generated/postgresql.report.json) |
| ClickHouse 26.11.1.1 | [Formatted SQL](migrations/ch.sql) | [3 changesets](generated/clickhouse.sql) | [DBAPI](generated/clickhouse.dbapi.yaml) | [5 items](generated/clickhouse.report.json) |

## How it works

1. [Render](render.sh) invokes Liquibase Core 4.33.0 with the [Genestack adapter](https://central.sonatype.com/artifact/com.genestack/liquibase-clickhouse/0.8.6) and ClickHouse JDBC 0.9.0. [Offline update-sql](https://docs.liquibase.com/pro/user-guide-4-33/how-do-i-manage-an-offline-database) processes includes, structured changes, raw SQL, DBMS filters and contexts. Each target gets fresh history. The script retains changeset markers and removes the variable banner.
2. Execute the entire SQL batch against a new [PGlite](postgres.cjs) or [chDB](clickhouse.py) database. The PoC does not send JDBC updates to servers or inspect deployed history.
3. [Convert](convert.cjs) the resulting catalogs into entities, global pointers and inline vendor expressions. Compact false flags, parse the resulting YAML, resolve pointers and record SQL hashes and limitations in sidecar files. Those sidecars keep uncertainty out of the DBAPI declaration tree.
4. [Test](test.cjs) the expected changeset identities, deleted and renamed columns, relationships, keys and native expressions. Replay in fresh databases to exercise PostgreSQL writes and [ClickHouse writes](probe.py). [Verify](verify.sh) compares all six files byte for byte with the published snapshots.

## Reproduce

Use Node.js 24+, Java 21, a POSIX shell and Python with chDB wheels. The tested host used macOS ARM64, Python 3.9.6 and Node 26. From the **dbapi** directory run the following. Java and Python dependencies stay in a temporary directory, apart from the existing Java runtime.

```sh
npm install --ignore-scripts --no-audit --no-fund
work=$(mktemp -d)
python3 -m venv "$work/venv"
export PYTHON="$work/venv/bin/python"
"$PYTHON" -m pip install chdb==4.5.1 chdb-core==26.11.1
"$PYTHON" poc/liquibase/fetch.py "$work/jars"
export LB_CP="$work/jars/*"
export JAVA="$(command -v java)"
npm run test:liquibase
```

[fetch.py](fetch.py) checks downloaded jars against [SHA-256 digests](jars.lock). The verifier uses an isolated copy and leaves the published snapshots untouched. With the checked-in SQL you can skip Java and the downloads of jars by running `node poc/liquibase/convert.cjs && node poc/liquibase/test.cjs` after installing the Node and Python dependencies. This overwrites the YAML and report files.

## Try another migration

Work in a disposable copy. Use trusted migrations only. Liquibase and embedded database engines execute code with local process privileges. Generated SQL and native definitions may contain sensitive literals.

Place a self-contained `root.yaml` and its includes in one directory. Both DBMS branches must create tables under `sales`. Run `sh render.sh /absolute/path/to/directory && node convert.cjs` from this PoC directory with the environment above. Inspect both reports and the generated SQL before using the snapshots. The fixture assertions and expected changeset lists are specific to the bundled examples. The renderer expects standard Liquibase changeset markers. Additional prologues, delimiters, executors, preconditions, or nonempty baselines require separate validation.


## DBAPI 0.1.0 safeguards

Snapshots expose provider types, inline `extension` expressions and root `extensions` for named vendor resources. The catalog mappers use a private intermediate representation. Only the published projection is a 0.1.0 document. The test scope is the supplied sales schemas. Full catalog exports, arbitrary SQL and other deployment environments require separate verification.

A unique identical match proposes a rename. Pass the reviewed source and destination as one quoted `#/path/from->#/path/to` argument, or retain an identical stable ID. A Liquibase column removal also needs matching complete coverage of the column set and an approved pointer. Isolated reverse fixtures declare completeness only for sales.orders.properties. Normal discovery stays partial. Never promote partial coverage to complete without independently checking the inventory.

The ClickHouse materialized view accumulates new inserts. Its creation does not reconstruct historical rows. Verify population independently. The detailed ClickHouse schema in examples requires a configured hot_cold storage policy with a cold volume. The portable migration fixture uses the local default storage environment.
