CREATE TABLE sales.orders (
  order_id String,
  buyer String,
  state String,
  CONSTRAINT orders_state CHECK (state IN ('new','paid'))
) ENGINE = MergeTree ORDER BY order_id;
