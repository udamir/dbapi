ALTER TABLE sales.orders RENAME COLUMN memo TO note;
ALTER TABLE sales.orders ADD COLUMN currency text NOT NULL DEFAULT 'EUR';
CREATE INDEX buyer_idx ON sales.orders ((payload #>> '{buyer,id}')) WHERE status='paid';
CREATE INDEX payload_idx ON sales.orders USING gin (payload jsonb_path_ops);
CREATE INDEX recent_paid ON sales.orders (customer_id, id DESC NULLS LAST) INCLUDE (total) WHERE status='paid';
