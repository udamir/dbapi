-- Changeset postgresql.yaml::rename-f5566316eb65a5b6::dbapi
ALTER TABLE sales.orders RENAME COLUMN memo TO note;

-- Changeset postgresql.yaml::index-35c505514fe400bf::dbapi
CREATE INDEX buyer_idx ON sales.orders USING btree (((payload #>> '{buyer,id}'::text[])) text_ops) WHERE (status = 'paid'::sales.status);

-- Changeset postgresql.yaml::index-4a5097f6b4aaeecc::dbapi
CREATE INDEX payload_idx ON sales.orders USING gin (payload jsonb_path_ops);

-- Changeset postgresql.yaml::view-a56a61a5b57ea55b::dbapi
CREATE VIEW sales.paid AS SELECT id,
    total
   FROM sales.orders
  WHERE status = 'paid'::sales.status;

