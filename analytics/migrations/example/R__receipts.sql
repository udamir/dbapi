CREATE OR REPLACE VIEW sales.receipts AS
  SELECT id, state, currency, payload #>> '{buyer,id}' AS buyer_id FROM sales.orders;
