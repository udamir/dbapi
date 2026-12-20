CREATE SCHEMA sales;
CREATE TABLE sales.orders (
  order_id text NOT NULL,
  buyer text NOT NULL,
  state text NOT NULL,
  CONSTRAINT orders_pk PRIMARY KEY (order_id),
  CONSTRAINT orders_state CHECK (state IN ('new','paid')),
  payload jsonb DEFAULT '{"channel":"web"}'::jsonb NOT NULL,
  CONSTRAINT payload_check CHECK ((jsonb_typeof(payload) = 'object' AND jsonb_typeof(payload->'channel') = 'string') IS TRUE)
);
CREATE INDEX orders_payload ON sales.orders USING gin (payload jsonb_path_ops);
ALTER TABLE sales.orders ENABLE ROW LEVEL SECURITY;
