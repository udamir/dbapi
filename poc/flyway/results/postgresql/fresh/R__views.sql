CREATE OR REPLACE VIEW sales."paid" AS SELECT id,
    total
   FROM sales.orders
  WHERE status = 'paid'::sales.status;
