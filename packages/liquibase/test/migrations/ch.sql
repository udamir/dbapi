--liquibase formatted sql
--changeset demo:ch-base dbms:clickhouse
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
--changeset demo:ch-evolve dbms:clickhouse
ALTER TABLE sales.orders RENAME COLUMN memo TO note;
ALTER TABLE sales.orders DROP COLUMN obsolete;
ALTER TABLE sales.orders ADD COLUMN payload String DEFAULT '{}';
--changeset demo:ch-read dbms:clickhouse
CREATE VIEW sales.paid AS SELECT id,total FROM sales.orders WHERE state='paid';
CREATE MATERIALIZED VIEW sales.totals ENGINE=SummingMergeTree ORDER BY customer_id AS SELECT customer_id,sum(total) AS amount FROM sales.orders GROUP BY customer_id;
--changeset demo:ch-skip dbms:clickhouse context:dev
CREATE TABLE sales.debug (id UInt8) ENGINE=Memory;
