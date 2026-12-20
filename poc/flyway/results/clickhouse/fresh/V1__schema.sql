CREATE DATABASE sales;

CREATE TABLE sales."orders" (
  "id" UInt64,
  "created" DateTime('UTC'),
  "customer_id" UInt64,
  "state" LowCardinality(String) DEFAULT 'draft',
  "total" Decimal(12, 2),
  "note" Nullable(String),
  "tags" Array(String),
  "tax" Decimal(12, 2) MATERIALIZED total * 0.2,
  "payload" String DEFAULT '{}',
  CONSTRAINT "positive" CHECK (total >= 0),
  INDEX "by_customer" customer_id TYPE minmax GRANULARITY 4
) ENGINE = MergeTree PARTITION BY toYYYYMM(created) ORDER BY ("customer_id", "id") TTL created + toIntervalDay(365) SETTINGS index_granularity = 4096;

CREATE MATERIALIZED VIEW sales."totals" ENGINE = SummingMergeTree ORDER BY customer_id SETTINGS index_granularity = 8192 AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;
