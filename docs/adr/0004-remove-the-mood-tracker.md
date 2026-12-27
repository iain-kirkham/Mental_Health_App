# Remove the mood tracker

The mood tracker is gone from the app. It wasn't connected to Tasks or Focus sessions, and it was the app's most sensitive data: health information that needs explicit consent and careful protection. That was a lot of responsibility for a feature that didn't fit the rest. The energy rating after a Focus session stays, because it is about the work itself.

It is being removed in two steps, because deleting the saved entries can't be undone and there are no backups. The frontend goes first. The backend's mood API and the `mood_entry` and `mood_consent` tables stay until the entries are deleted in a later change. Until then, deleting an account still deletes its mood entries, and the privacy policy says they are kept.
