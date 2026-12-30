-- What the desktop's Edit kitchen page sets: the kitchen's drawing, its short name and where it is,
-- how long a ticket should take there, and after how many minutes one counts as late (empty: the
-- restaurant's own kitchen delay alert).
ALTER TABLE kitchen_terminals ADD COLUMN icon text CHECK (icon IN ('kitchen', 'chef-hat', 'glass', 'cake'));
ALTER TABLE kitchen_terminals ADD COLUMN short_name text;
ALTER TABLE kitchen_terminals ADD COLUMN location text;
ALTER TABLE kitchen_terminals ADD COLUMN target_minutes integer CHECK (target_minutes BETWEEN 1 AND 120);
ALTER TABLE kitchen_terminals ADD COLUMN late_minutes integer CHECK (late_minutes BETWEEN 1 AND 180);
