-- Changeset postgresql.yaml::rename-324e11f2f239b779::dbapi
ALTER TABLE "sales"."orders" RENAME COLUMN "memo" TO "note";

-- Changeset postgresql.yaml::index-93b99f50dc493e56::dbapi
CREATE INDEX "buyer_idx" ON "sales"."orders" USING "btree" (((payload #>> '{buyer,id}'::text[])) "text_ops") WHERE (status = 'paid'::sales.status);

-- Changeset postgresql.yaml::index-47405ea8f8ccecbc::dbapi
CREATE INDEX "payload_idx" ON "sales"."orders" USING "gin" ("payload" "jsonb_path_ops");

-- Changeset postgresql.yaml::view-0988a1b48d02d833::dbapi
CREATE VIEW "sales"."paid" AS SELECT id,
    total
   FROM sales.orders
  WHERE status = 'paid'::sales.status;

