# DBAPI 0.1.0 compatibility

[Compatibility workbook](DBAPI-0.1.0-three-measures.xlsx) · [Provider inventory](../analytics/inventory.md) · [Coverage analysis](../analytics/schema-gaps/v01/README.md)

Representation measures whether a document can preserve a known definition. Discovery measures what a reader can infer from migrations and catalog metadata. Generation measures whether a complete declaration supplies enough information to reproduce the schema.

Fit native, Fit via expression and Fit via extension count toward coverage. Not fit earns no credit. NA is excluded. Each provider has its own applicable topics. PostgreSQL has a 60% project weight. The remaining 36 providers share 40% proportionally. See Weights and Method for inputs and assumptions.

## Version 0.1.0 results

| Measure | Weighted fit | Weighted fit without extensions | Raw applicable pairs |
|---|---:|---:|---:|
| Representation | 100.00% | 86.01% | 4,887 |
| Discovery | 82.40% | 54.84% | 4,887 |
| Generation | 99.81% | 77.76% | 3,263 |

The weighted measures use 196 scoring topics. Raw counts use the 478 paths before grouping. The Audit fixes tab documents additional paths outside that baseline. PostgreSQL-based profiles exclude security labels on collations. The [audit](../analytics/schema-gaps/v01/README.md) explains the remaining discovery and enforcement gaps.
