CREATE SCHEMA shop;

CREATE TABLE shop.customers (
  id bigint PRIMARY KEY
);

CREATE TABLE shop.orders (
  id bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES shop.customers (id),
  total numeric(12, 2) NOT NULL DEFAULT 0,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX orders_customer
  ON shop.orders (customer_id);
