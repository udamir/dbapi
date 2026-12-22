CREATE DATABASE sales;
CREATE TABLE sales.orders (
 id UInt64, created DateTime('UTC'), customer_id UInt64,
 state LowCardinality(String) DEFAULT 'draft',
 total Decimal(12, 2), memo Nullable(String),
 tags Array(String), tax Decimal(12, 2) MATERIALIZED total * 0.2,
 CONSTRAINT positive CHECK total >= 0,
 INDEX by_customer customer_id TYPE minmax GRANULARITY 4
) ENGINE=MergeTree PARTITION BY toYYYYMM(created) ORDER BY (customer_id,id)
TTL created + INTERVAL 365 DAY SETTINGS index_granularity=4096;
