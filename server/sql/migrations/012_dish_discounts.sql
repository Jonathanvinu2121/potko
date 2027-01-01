-- A discount on one dish of a bill, beside the discount on the whole bill. Only new columns with
-- "no discount" as their value: bills already in the database stay exactly as they are.
ALTER TABLE order_items
  ADD COLUMN discount_type   text NOT NULL DEFAULT 'pct' CHECK (discount_type IN ('pct', 'amount')),
  ADD COLUMN discount_value  numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  ADD COLUMN discount_reason text,
  ADD COLUMN discount_by     int REFERENCES users(id);
