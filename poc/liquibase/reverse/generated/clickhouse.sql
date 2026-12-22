-- Changeset clickhouse.yaml::rename-9be7ced3d84dea09::dbapi
ALTER TABLE sales.orders RENAME COLUMN memo TO note;

-- Changeset clickhouse.yaml::drop-283e5a9ad2035412::dbapi
ALTER TABLE sales.orders DROP COLUMN obsolete;

-- Changeset clickhouse.yaml::add-96ca9043da9b0c47::dbapi
ALTER TABLE sales.orders ADD COLUMN payload String DEFAULT '{}';

-- Changeset clickhouse.yaml::view-010552f4e8c84084::dbapi
CREATE VIEW sales.paid AS SELECT id, total FROM sales.orders WHERE state = 'paid';

-- Changeset clickhouse.yaml::materializedView-5a70a24a8e258db5::dbapi
CREATE MATERIALIZED VIEW sales.totals ENGINE = SummingMergeTree ORDER BY customer_id SETTINGS index_granularity = 8192, auto_statistics_types = '', default_compression_codec = 'LZ4' AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;

