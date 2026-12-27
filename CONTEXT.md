# Mental Planner

A task planner for people with ADHD: users schedule Tasks onto a daily timeline, track time against them, and run focused work sessions.

## Language

**Task**:
A user-scheduled unit of work with a title, a scheduled date, and optional planned/actual time. Owns Subtasks and TaskTimeEntries.

**Time box**:
The start and end a Task is given on the Today timeline. Stretching a time box also changes the Task's planned time, and changing the planned time resizes the box; moving it changes neither its length nor the planned time. A box is never shorter than 15 minutes, even if the planned time is.
_Avoid_: schedule (a Task is scheduled to a day, with or without a time box)

**Important**:
Whether a Task matters to the user, however soon it is needed. Worked out from the Task's category, which the user can mark as always important, unless they have answered for that Task themselves; their own answer always wins. Shown with its reason. A Task that is Important but not Urgent (often shortened to IBNU) is the kind that gets put off until it becomes a crisis. See [ADR 0005](docs/adr/0005-importance-and-urgency-replace-priority.md).
_Avoid_: priority (it mixed up Important and Urgent)

**Urgent**:
Whether a Task is needed soon. Worked out from its due date, from two days before until it is done, unless the user has answered for that Task themselves.

**Due date**:
The day a Task has to be finished by. Optional, and separate from the day it is scheduled for.
_Avoid_: deadline

**TaskTimeEntry**:
A single logged record of time spent on a Task — one Stopwatch run, one Focus session, or one hand-entered amount. Recorded as history; whether it also changes the Task's Actual minutes depends on its source.

**Run**:
One continuous intention to time something, as either a Stopwatch run or a Focus session. A Run spans its pauses: pausing saves the minutes so far but does not end it. It ends when it is stopped (Stopwatch only), cancelled, interrupted, or (Focus only) reaches its full length, and leaves at most one TaskTimeEntry. Starting to time something else, completing the Task, or deleting the Task all interrupt it; after a deletion, the entry is kept without a Task. A user has at most one Run at a time, shared by all their devices: starting one on a phone interrupts the one on a laptop. See [ADR 0003](docs/adr/0003-server-tracked-runs.md).
_Avoid_: timer (the tool, not the thing being timed), timer session

**Stopwatch run**:
An open-ended Run against a Task, with no target length.

**Cancel**:
Ending a Run by discarding only the time since its last pause. Minutes already saved at a pause are kept and recorded as a TaskTimeEntry.

**Focus session**:
A fixed-length Run, usually tracked against a Task. One interrupted before its full length is recorded as a shorter Focus session, without asking for a rating. A completed one is optionally rated afterward with a quality score (1–5) and an energy rating (energized/drained), plus free-text notes. Merges what used to be two separate things — a plain countdown timer and a standalone Pomodoro session — into one TaskTimeEntry source; see [ADR 0002](docs/adr/0002-unify-pomodoro-into-time-entries.md).
_Avoid_: Pomodoro session, countdown session

**Actual minutes**:
A Task's running total of tracked time. Changed only through four operations: applying a manual entry (adds), unwinding a manual entry (subtracts, floored at 0, used when that entry is deleted), counting a Run (adds whatever part of its time hasn't been added yet, each time it is paused or ends), and correcting it (the user edits the total itself, leaving no TaskTimeEntry). Editing anything else about a Task never changes it. A Stopwatch/Focus TaskTimeEntry is history only — it never itself changes Actual minutes, since counting the Run already did.
_Avoid_: tracked time, actualMinutes (field name, not the concept)
