-- Changeset pg.yaml::pg-base::demo
CREATE SCHEMA sales;

CREATE TABLE sales.customers (id BIGINT NOT NULL, obsolete TEXT, CONSTRAINT customers_pkey PRIMARY KEY (id));

-- Changeset pg.yaml::pg-evolve::demo
ALTER TABLE sales.customers DROP COLUMN obsolete;

ALTER TABLE sales.customers ADD email TEXT;

-- Changeset pg.sql::pg-orders::demo
CREATE TYPE sales.status AS ENUM ('draft','paid','cancelled');

CREATE TABLE sales.orders (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 customer_id bigint NOT NULL REFERENCES sales.customers(id) ON DELETE CASCADE,
 status sales.status NOT NULL DEFAULT 'draft',
 total numeric(12,2) NOT NULL CHECK (total >= 0),
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 memo text,
 tax numeric GENERATED ALWAYS AS (total * 0.2) STORED,
 CONSTRAINT payload_object CHECK (jsonb_typeof(payload)='object')
);

-- Changeset pg.sql::pg-review::demo
ALTER TABLE sales.orders RENAME COLUMN memo TO note;

CREATE INDEX buyer_idx ON sales.orders ((payload #>> '{buyer,id}')) WHERE status='paid';

CREATE INDEX payload_idx ON sales.orders USING gin (payload jsonb_path_ops);

CREATE VIEW sales.paid AS SELECT id, total FROM sales.orders WHERE status='paid';

