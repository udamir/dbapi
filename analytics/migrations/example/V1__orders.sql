-- Run once in an empty test database.
CREATE SCHEMA sales;
CREATE TYPE sales.state AS ENUM ('new', 'paid');
CREATE TABLE sales.orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  state sales.state NOT NULL DEFAULT 'new',
  payload jsonb NOT NULL,
  obsolete text,
  currency text GENERATED ALWAYS AS (payload ->> 'currency') STORED,
  CONSTRAINT valid_payload CHECK ((
    jsonb_typeof(payload) = 'object'
    AND jsonb_typeof(payload -> 'currency') = 'string'
    AND (payload -> 'currency') IN ('"EUR"'::jsonb, '"USD"'::jsonb)
    AND jsonb_typeof(payload -> 'buyer') = 'object'
    AND jsonb_typeof(payload #> '{buyer,id}') = 'string'
    AND (payload #> '{buyer,id}') <> '""'::jsonb
    AND (NOT (payload ? 'memo')
         OR jsonb_typeof(payload -> 'memo') IN ('null', 'string'))
  ) IS TRUE)
);
