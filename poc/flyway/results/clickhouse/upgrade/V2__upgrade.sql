ALTER TABLE sales."orders" RENAME COLUMN "memo" TO "note";

ALTER TABLE sales."orders" ADD COLUMN "payload" String DEFAULT '{}';

CREATE MATERIALIZED VIEW sales."totals" ENGINE = SummingMergeTree ORDER BY customer_id SETTINGS index_granularity = 8192 AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;
