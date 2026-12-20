CREATE TABLE `example-project.sales.orders` (
  order_id STRING NOT NULL,
  buyer STRING NOT NULL,
  state STRING NOT NULL,
  PRIMARY KEY (order_id) NOT ENFORCED
);
