-- The mood tracker was removed (ADR 0004). This permanently deletes every mood entry and consent.
DROP TABLE mood_entry;
DROP TABLE mood_consent;
