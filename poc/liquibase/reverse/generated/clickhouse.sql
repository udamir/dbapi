-- Changeset clickhouse.yaml::rename-77a0525270ed6896::dbapi
ALTER TABLE "sales"."orders" RENAME COLUMN "memo" TO "note";

-- Changeset clickhouse.yaml::drop-02933fa6282245d1::dbapi
ALTER TABLE "sales"."orders" DROP COLUMN "obsolete";

-- Changeset clickhouse.yaml::add-f0c9be23292beee5::dbapi
ALTER TABLE "sales"."orders" ADD COLUMN "payload" String DEFAULT '{}';

-- Changeset clickhouse.yaml::view-f9b342a6e7891bc1::dbapi
CREATE VIEW "sales"."paid" AS SELECT id, total FROM sales.orders WHERE state = 'paid';

-- Changeset clickhouse.yaml::materializedView-2d60629b2c888654::dbapi
CREATE MATERIALIZED VIEW sales.totals (`customer_id` UInt64, `amount` Decimal(38, 2)) ENGINE = SummingMergeTree ORDER BY customer_id SETTINGS index_granularity = 8192, auto_statistics_types = '', default_compression_codec = 'LZ4' AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;

