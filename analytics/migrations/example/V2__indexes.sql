ALTER TABLE sales.orders DROP COLUMN obsolete;
CREATE INDEX orders_payload_gin ON sales.orders USING gin (payload jsonb_path_ops);
CREATE INDEX buyer_old ON sales.orders ((payload #>> '{buyer,id}'));
ALTER INDEX sales.buyer_old RENAME TO orders_buyer;
