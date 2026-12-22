CREATE TABLE customers (
  id bigint,
  tenant bigint,
  CONSTRAINT customers_pk PRIMARY KEY (tenant, id)
);

CREATE TABLE orders (
  id bigint PRIMARY KEY,
  tenant bigint NOT NULL,
  customer bigint,
  total numeric NOT NULL DEFAULT 0,
  created timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE orders ADD CONSTRAINT customer_fk
  FOREIGN KEY (tenant, customer) REFERENCES customers (tenant, id)
  ON DELETE SET NULL (customer);

ALTER TABLE orders ADD CONSTRAINT nonnegative CHECK (total >= 0) NOT VALID;

CREATE INDEX recent ON orders (customer, created DESC)
  INCLUDE (total) WHERE customer IS NOT NULL;
