-- Priority mixed up how much a Task matters with how soon it is needed. Both are now worked out, from
-- the user's important categories and the Task's due date. These columns hold only what the user has
-- decided for themselves: NULL means "work it out".
ALTER TABLE task ADD COLUMN due_date DATE;
ALTER TABLE task ADD COLUMN important BOOLEAN;
ALTER TABLE task ADD COLUMN urgent BOOLEAN;

UPDATE task SET urgent = TRUE WHERE priority = 'URGENT';
UPDATE task SET important = TRUE WHERE priority = 'HIGH';

ALTER TABLE task DROP COLUMN priority;

-- One row per user, holding an encrypted JSON array of category names, for the same reason as
-- category_colors: the names are the user's own words.
CREATE TABLE important_categories (
    user_id VARCHAR(255) PRIMARY KEY,
    categories TEXT NOT NULL
);
