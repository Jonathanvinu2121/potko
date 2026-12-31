-- Any number of restaurants on one server, and a set-up that starts in the app.

ALTER TABLE restaurants
  ADD COLUMN code           text,                        -- six digits: a person types it once on a new phone
  -- How far the set-up in the app has got: {"steps": {"tables": "done", "menu": "later"}, "finished_at": "..."}.
  -- Empty: the restaurant was there before this existed, and is not asked anything.
  ADD COLUMN setup          jsonb NOT NULL DEFAULT '{}',
  -- Set while a new restaurant tries things out. Empty: it is open, and its orders are never cleared.
  ADD COLUMN practice_since timestamptz;

-- A code for every restaurant already here: 7919 and 900000 share no factor, so no two are the same.
WITH start AS (SELECT floor(random() * 900000)::bigint AS n)
UPDATE restaurants r SET code = (100000 + (r.id::bigint * 7919 + start.n) % 900000)::text FROM start;
ALTER TABLE restaurants
  ALTER COLUMN code SET DEFAULT (100000 + floor(random() * 900000)::int)::text,
  ALTER COLUMN code SET NOT NULL;
CREATE UNIQUE INDEX restaurants_code_key ON restaurants (code);

-- A Staff ID belongs to one restaurant: every restaurant may have its own A-101.
DROP INDEX users_login_id_key;
CREATE UNIQUE INDEX users_login_id_key ON users (restaurant_id, lower(login_id));
CREATE INDEX users_login_id_idx ON users (lower(login_id));
