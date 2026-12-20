ALTER TABLE sales."orders" RENAME COLUMN "memo" TO "note";

ALTER TABLE sales."orders" ADD COLUMN "currency" text DEFAULT 'EUR'::text NOT NULL;

CREATE INDEX "buyer_idx" ON sales."orders" USING "btree" (((payload #>> '{buyer,id}'::text[])) "text_ops" asc NULLS last) WHERE (status = 'paid'::sales.status);

CREATE INDEX "payload_idx" ON sales."orders" USING "gin" ("payload" "jsonb_path_ops");

CREATE INDEX "recent_paid" ON sales."orders" USING "btree" ("customer_id" "int8_ops" asc NULLS last, "id" "int8_ops" desc NULLS last) INCLUDE ("total") WHERE (status = 'paid'::sales.status);
