CREATE DATABASE sales;
CREATE TABLE sales.orders (customer_id UInt64, total Decimal(18, 2))
ENGINE = MergeTree ORDER BY customer_id;
CREATE MATERIALIZED VIEW sales.totals (customer_id UInt64, amount Decimal(38, 2))
ENGINE = SummingMergeTree ORDER BY customer_id SETTINGS index_granularity = 8192
AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;
