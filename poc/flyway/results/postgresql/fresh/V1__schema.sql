CREATE SCHEMA sales;

CREATE TYPE sales."status" AS ENUM ('draft', 'paid', 'cancelled');

CREATE TABLE sales."customers" (
  "id" bigint NOT NULL,
  "email" text,
  CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE sales."orders" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME sales."orders_id_seq" START WITH 1000 INCREMENT BY 10 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 50 NO CYCLE) NOT NULL,
  "customer_id" bigint NOT NULL,
  "status" sales.status DEFAULT 'draft'::sales.status NOT NULL,
  "total" numeric(12,2) NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "note" text,
  "tax" numeric GENERATED ALWAYS AS ((total * 0.2)) STORED,
  "currency" text DEFAULT 'EUR'::text NOT NULL,
  CONSTRAINT "orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "orders_total_check" CHECK ((total >= (0)::numeric)),
  CONSTRAINT "payload_object" CHECK ((jsonb_typeof(payload) = 'object'::text))
);

ALTER TABLE sales."orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES sales."customers" ("id") MATCH simple ON UPDATE NO ACTION ON DELETE CASCADE;

CREATE INDEX "buyer_idx" ON sales."orders" USING "btree" (((payload #>> '{buyer,id}'::text[])) "text_ops" asc NULLS last) WHERE (status = 'paid'::sales.status);

CREATE INDEX "payload_idx" ON sales."orders" USING "gin" ("payload" "jsonb_path_ops");

CREATE INDEX "recent_paid" ON sales."orders" USING "btree" ("customer_id" "int8_ops" asc NULLS last, "id" "int8_ops" desc NULLS last) INCLUDE ("total") WHERE (status = 'paid'::sales.status);
