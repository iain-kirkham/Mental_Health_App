# The server keeps Runs, and does the adding

Status: accepted

A Run used to exist only in the browser that started it, which added its minutes to the Task's Actual minutes by reading the total and sending back a new one ([ADR 0001](./0001-actual-minutes-checkpoint-stays-client-trusted.md)). Time added elsewhere in between could be overwritten, and other devices couldn't see the Run. This is the "server-tracked timer sessions" piece of [ADR 0002](./0002-unify-pomodoro-into-time-entries.md).

A device now sends the Run as it last left it (`PUT /api/runs/{key}`). The server remembers how many of its minutes it has counted, adds only the difference, and creates the TaskTimeEntry when the Run ends, all in one transaction. Other devices read `GET /api/runs/current`.

Devices still work offline, so what they send may be late, repeated or out of date:

- Time the user recorded on any device counts, even if the Run has since ended elsewhere. Of several totals for one Run, the longest is kept.
- A Focus session that ran out unattended ends the Run only if nothing happened to it elsewhere. Otherwise a laptop left open could undo a cancel made on a phone.
- Otherwise the user's latest action decides whether the Run is going or paused, and which of two Runs is the current one. The other ends at that moment.
- Two Runs finished on different devices are both kept, even if they overlap. The user can see that and delete one, but couldn't see time that was dropped.

## Considered options

- **Start, pause, resume and stop endpoints.** Rejected: each would have to arrive once and in order, which an offline device can't promise. Sending the whole Run can be repeated and can skip steps.
- **Pushing changes to other devices.** Left out: they check when opened, and every so often while visible. That is enough for one person moving between devices, and needs no open connections.

## Consequences

- "Latest" compares the devices' own clocks, as only they know when an offline action happened. A device whose clock is wrong can win or lose an argument it shouldn't, but recorded time is kept either way.
- `timer_run` keeps a row for every Run, so hearing about an old one again changes nothing.
- Setting Actual minutes directly is now only for corrections by hand, and for browsers still running the previous version.
