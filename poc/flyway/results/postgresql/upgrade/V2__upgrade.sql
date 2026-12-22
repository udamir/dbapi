ALTER TABLE sales.orders RENAME COLUMN memo TO note;

ALTER TABLE sales.orders ADD COLUMN currency text DEFAULT 'EUR' NOT NULL;

CREATE INDEX buyer_idx ON sales.orders USING btree (((payload #>> '{buyer,id}'::text[]))) WHERE (status = 'paid'::sales.status);

CREATE INDEX payload_idx ON sales.orders USING gin (payload jsonb_path_ops);

CREATE INDEX recent_paid ON sales.orders USING btree (customer_id, id desc NULLS last) INCLUDE (total) WHERE (status = 'paid'::sales.status);
