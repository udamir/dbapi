-- Changeset ch.sql::ch-base::demo
CREATE DATABASE sales;

CREATE TABLE sales.orders (
 id UInt64, created DateTime('UTC'), customer_id UInt64,
 state LowCardinality(String) DEFAULT 'draft',
 total Decimal(12, 2), memo Nullable(String), obsolete UInt8,
 tags Array(String), tax Decimal(12, 2) MATERIALIZED total * 0.2,
 CONSTRAINT positive CHECK total >= 0,
 INDEX by_customer customer_id TYPE minmax GRANULARITY 4
) ENGINE=MergeTree PARTITION BY toYYYYMM(created) ORDER BY (customer_id,id)
TTL created + INTERVAL 365 DAY SETTINGS index_granularity=4096;

-- Changeset ch.sql::ch-evolve::demo
ALTER TABLE sales.orders RENAME COLUMN memo TO note;

ALTER TABLE sales.orders DROP COLUMN obsolete;

ALTER TABLE sales.orders ADD COLUMN payload String DEFAULT '{}';

-- Changeset ch.sql::ch-read::demo
CREATE VIEW sales.paid AS SELECT id,total FROM sales.orders WHERE state='paid';

CREATE MATERIALIZED VIEW sales.totals ENGINE=SummingMergeTree ORDER BY customer_id AS SELECT customer_id,sum(total) AS amount FROM sales.orders GROUP BY customer_id;

