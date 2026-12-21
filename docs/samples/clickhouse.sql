CREATE DATABASE shop;

CREATE TABLE shop.events (
  customer_id UInt64,
  created_at DateTime('UTC'),
  event_type LowCardinality(String),
  tags Array(String),
  note Nullable(String)
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(created_at)
ORDER BY (customer_id, created_at);
