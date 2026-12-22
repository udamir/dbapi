# Migration packages

Both packages work with PostgreSQL and ClickHouse. Import produces a schema snapshot. Generation returns files in memory for review. A snapshot cannot recover historical data changes, execution conditions or rollback scripts.

## Choose an import mode

| Input | Static | Catalog (default) |
|---|---|---|
| Flyway | Reads ordered SQL files without execution | Runs Flyway and inspects a disposable server |
| Liquibase | Executes offline Java rendering and parses SQL | Renders SQL, executes it and inspects a disposable server |

Catalog mode inspects one lowercase namespace. Diagnostics and coverage accompany the result and stay outside the DBAPI document. Review warnings before generating a baseline.

::: warning Trusted execution
Run catalog replay and Liquibase rendering only on a dedicated, single-user, non-root worker. Review all scripts, changelogs, plugins and executables before setting `trusted: true`. Local servers use passwordless loopback connections. The temporary directory isolates database files only. Executed code can access host resources.
:::

## @dbapi/flyway

<!--@include: ../packages/flyway/README.md{3,}-->

## @dbapi/liquibase

<!--@include: ../packages/liquibase/README.md{3,}-->
