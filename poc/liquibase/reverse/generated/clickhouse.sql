-- Changeset clickhouse.yaml::rename-f168d5678ef592e9::dbapi
ALTER TABLE sales.orders RENAME COLUMN memo TO note;

-- Changeset clickhouse.yaml::drop-b2a073ca1a12b347::dbapi
ALTER TABLE sales.orders DROP COLUMN obsolete;

-- Changeset clickhouse.yaml::add-860781596568885f::dbapi
ALTER TABLE sales.orders ADD COLUMN payload String DEFAULT '{}';

-- Changeset clickhouse.yaml::view-75239b77372c7eaa::dbapi
CREATE VIEW sales.paid AS SELECT id, total FROM sales.orders WHERE state = 'paid';

-- Changeset clickhouse.yaml::materializedView-389151ecd879aced::dbapi
CREATE MATERIALIZED VIEW sales.totals ENGINE = SummingMergeTree ORDER BY customer_id SETTINGS index_granularity = 8192, auto_statistics_types = '', default_compression_codec = 'LZ4' AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;

