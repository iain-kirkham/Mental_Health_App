# Mental Planner

A task planner and mental-health tracking app: users schedule Tasks onto a daily timeline, track time against them, log moods, and run focused work sessions.

## Language

**Task**:
A user-scheduled unit of work with a title, a scheduled date, and optional planned/actual time. Owns Subtasks and TaskTimeEntries.

**Time box**:
The start and end a Task is given on the Today timeline. Stretching a time box also changes the Task's planned time, and changing the planned time resizes the box; moving it changes neither its length nor the planned time. A box is never shorter than 15 minutes, even if the planned time is.
_Avoid_: schedule (a Task is scheduled to a day, with or without a time box)

**TaskTimeEntry**:
A single logged record of time spent on a Task — one Stopwatch run, one Focus session, or one hand-entered amount. Recorded as history; whether it also changes the Task's Actual minutes depends on its source.

**Mood entry**:
How the user felt at one moment: a mood from 1 (very bad) to 5 (very good), with optional contributing factors and notes. An entry the server doesn't have yet is kept in the browser, and the journal shows it as not saved yet.
_Avoid_: mood log, journal entry

**Run**:
One continuous intention to time something, as either a Stopwatch run or a Focus session. A Run spans its pauses: pausing saves the minutes so far but does not end it. It ends when it is stopped (Stopwatch only), cancelled, interrupted, or (Focus only) reaches its full length, and leaves at most one TaskTimeEntry. Starting to time something else, completing the Task, or deleting the Task all interrupt it; after a deletion, the entry is kept without a Task. A user has at most one Run at a time.
_Avoid_: timer (the tool, not the thing being timed)

**Stopwatch run**:
An open-ended Run against a Task, with no target length.

**Cancel**:
Ending a Run by discarding only the time since its last pause. Minutes already saved at a pause are kept and recorded as a TaskTimeEntry.

**Focus session**:
A fixed-length Run, usually tracked against a Task. One interrupted before its full length is recorded as a shorter Focus session, without asking for a rating. A completed one is optionally rated afterward with a quality score (1–5) and an energy rating (energized/drained), plus free-text notes. Merges what used to be two separate things — a plain countdown timer and a standalone Pomodoro session — into one TaskTimeEntry source; see [ADR 0002](docs/adr/0002-unify-pomodoro-into-time-entries.md).
_Avoid_: Pomodoro session, countdown session

**Timer session** (planned — not yet implemented, see [ADR 0002](docs/adr/0002-unify-pomodoro-into-time-entries.md)):
The server-tracked record of an in-progress Stopwatch or Focus run. Intended to replace the current client-computed Actual minutes total so a run's persist can be reconciled against a concurrent manual entry instead of overwriting it; see [ADR 0001](docs/adr/0001-actual-minutes-checkpoint-stays-client-trusted.md).

**Actual minutes**:
A Task's running total of tracked time. Changed only through four operations: applying a manual entry (adds), unwinding a manual entry (subtracts, floored at 0, used when that entry is deleted), recording a timer checkpoint (sets the total directly, from a Stopwatch or Focus run's elapsed time), and correcting it (the user edits the total itself, leaving no TaskTimeEntry). Editing anything else about a Task never changes it. A Stopwatch/Focus TaskTimeEntry is history only — it never itself changes Actual minutes, since a checkpoint already did.
_Avoid_: tracked time, actualMinutes (field name, not the concept)
