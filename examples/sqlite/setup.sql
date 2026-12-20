CREATE TABLE main.orders (
  order_id TEXT NOT NULL,
  buyer TEXT NOT NULL,
  state TEXT NOT NULL,
  CONSTRAINT orders_pk PRIMARY KEY (order_id),
  CONSTRAINT orders_state CHECK (state IN ('new','paid'))
) STRICT;
