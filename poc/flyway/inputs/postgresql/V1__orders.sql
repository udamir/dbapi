CREATE SCHEMA sales;
CREATE TYPE sales.status AS ENUM ('draft','paid','cancelled');
CREATE TABLE sales.customers (id bigint PRIMARY KEY, email text);
CREATE TABLE sales.orders (
  id bigint GENERATED ALWAYS AS IDENTITY (START WITH 1000 INCREMENT BY 10 CACHE 50) PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES sales.customers(id) ON DELETE CASCADE,
  status sales.status NOT NULL DEFAULT 'draft',
  total numeric(12,2) NOT NULL CHECK (total >= 0),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  memo text,
  tax numeric GENERATED ALWAYS AS (total * 0.2) STORED,
  CONSTRAINT payload_object CHECK (jsonb_typeof(payload)='object')
);
