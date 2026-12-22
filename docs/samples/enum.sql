CREATE SCHEMA sales;
CREATE TYPE sales.order_state AS ENUM ('new', 'paid', 'can''t ship');
CREATE TABLE sales.orders (
  id bigint PRIMARY KEY,
  state sales.order_state NOT NULL DEFAULT 'new'
);
