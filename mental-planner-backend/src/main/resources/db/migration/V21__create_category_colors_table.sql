-- The colours a user has chosen for their categories: one row per user, holding an encrypted JSON
-- object of category name -> palette index. Category names are the user's own words, so they are
-- encrypted like Task.category, and so can't be rows or keys of their own.
CREATE TABLE category_colors (
    user_id VARCHAR(255) PRIMARY KEY,
    colors TEXT NOT NULL
);
