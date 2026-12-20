CREATE TABLE dbo.orders (
  order_id varchar(32) NOT NULL,
  buyer varchar(32) NOT NULL,
  state varchar(32) NOT NULL,
  CONSTRAINT orders_pk PRIMARY KEY (order_id),
  CONSTRAINT orders_state CHECK (state IN ('new','paid'))
);
