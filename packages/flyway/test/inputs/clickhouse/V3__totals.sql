CREATE MATERIALIZED VIEW sales.totals ENGINE=SummingMergeTree ORDER BY customer_id AS SELECT customer_id,sum(total) AS amount FROM sales.orders GROUP BY customer_id;
