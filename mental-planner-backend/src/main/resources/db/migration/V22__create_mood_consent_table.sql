-- Who has agreed to their mood entries being stored, and when. Moods can say something about a
-- person's health, so none are saved without this. Withdrawing removes the row and the entries.
CREATE TABLE mood_consent (
    user_id VARCHAR(255) PRIMARY KEY,
    given_at TIMESTAMPTZ(6) NOT NULL
);
