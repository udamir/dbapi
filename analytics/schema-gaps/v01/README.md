# DBAPI 0.1.0 coverage

[52 provider cases](cases.md) · [Acceptance criteria](cases.json) · [Discovery and generation](discovery/README.md) · [Compatibility workbook](../../../compatibility/README.md)

The assessment covers 46 findings and six controls across 37 providers. The case counts and workbook pairs overlap. Run `npm test` from the repository root to verify the local regression cases.

## Migration evidence

[Flyway](../../../poc/flyway/README.md) and [Liquibase](../../../poc/liquibase/README.md) demonstrate schema reconstruction for PostgreSQL and ClickHouse. Compare the projected catalogs and verify data-dependent behavior separately.

## Workbook verification

Run `npm run test:analytics` to check the 478 scored paths against the [551 applicable gaps](pairs.json), provider weights and per-stage totals. The separate runtime rows are excluded.

| Measure | Not fit pairs | Interpretation |
|---|---:|---|
| Representation | 0 | A design estimate that includes opaque vendor definitions. |
| Discovery | 551 | Requires information the profile cannot fully infer. PostgreSQL 17 accounts for 17. |
| Generation | 9 | All nine also fail discovery. |
