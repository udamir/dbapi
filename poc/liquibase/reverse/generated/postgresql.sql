-- Changeset postgresql.yaml::rename-02119920ad9fbcfd::dbapi
ALTER TABLE sales.orders RENAME COLUMN memo TO note;

-- Changeset postgresql.yaml::index-6c62567378844b0d::dbapi
CREATE INDEX buyer_idx ON sales.orders USING btree (((payload #>> '{buyer,id}'::text[]))) WHERE (status = 'paid'::sales.status);

-- Changeset postgresql.yaml::index-4748e16e20db2f0c::dbapi
CREATE INDEX payload_idx ON sales.orders USING gin (payload jsonb_path_ops);

-- Changeset postgresql.yaml::view-08205d686f394333::dbapi
CREATE VIEW sales.paid AS SELECT id,
    total
   FROM sales.orders
  WHERE status = 'paid'::sales.status;

