ALTER TABLE sales.orders RENAME COLUMN memo TO note;
ALTER TABLE sales.orders ADD COLUMN payload String DEFAULT '{}';
