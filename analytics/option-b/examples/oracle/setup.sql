CREATE TABLE SALES.ORDERS (
  order_id VARCHAR2(32 CHAR) NOT NULL,
  buyer VARCHAR2(32 CHAR) NOT NULL,
  state VARCHAR2(32 CHAR) NOT NULL,
  CONSTRAINT orders_pk PRIMARY KEY (order_id),
  CONSTRAINT orders_state CHECK (state IN ('new','paid'))
);
