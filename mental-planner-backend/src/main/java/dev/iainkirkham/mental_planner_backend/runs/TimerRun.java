package dev.iainkirkham.mental_planner_backend.runs;

import dev.iainkirkham.mental_planner_backend.timeentries.TimeEntrySource;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;

/**
 * One Run: a Stopwatch run or a Focus session. {@link RunService} holds the rules for changing it.
 */
@Entity
@Table(name = "timer_run")
@Getter
@Setter
@NoArgsConstructor
public class TimerRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private String userId;

    /** Chosen by the device that started it, so it can be named before the server hears of it. */
    @Column(name = "run_key", nullable = false, length = 64)
    private String runKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TimeEntrySource source;

    @Column(name = "task_id")
    private Long taskId;

    /** Focus sessions only. */
    @Column(name = "length_minutes")
    private Integer lengthMinutes;

    /** The user's own date when it started, which the server can't work out. */
    @Column(name = "entry_date", nullable = false)
    private LocalDate entryDate;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    /** When the current unpaused stretch began. Null while paused, and once over. */
    @Column(name = "running_since")
    private Instant runningSince;

    /** Time from the stretches before the current one. */
    @Column(nullable = false)
    private int seconds;

    /** When the user last started, paused or resumed it. */
    @Column(name = "changed_at", nullable = false)
    private Instant changedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    /** Minutes already included in the Task's Actual minutes. */
    @Column(name = "counted_minutes", nullable = false)
    private int countedMinutes;

    /** The TaskTimeEntry it left. Null if it was too short to leave one, or that was deleted. */
    @Column(name = "entry_id")
    private Long entryId;

    /** Goes up with every change, so a device can tell whether it has seen the latest one. */
    @Column(nullable = false)
    private int revision;

    public boolean isOver() {
        return endedAt != null;
    }

    /** All of its time as of {@code at}, never more than a Focus session's full length. */
    int secondsAt(Instant at) {
        long current = runningSince == null ? 0 : Math.max(0, Duration.between(runningSince, at).toSeconds());
        long total = seconds + current;
        return (int) (lengthMinutes == null ? total : Math.min(total, lengthMinutes * 60L));
    }

    /** When it stopped counting time, given that it was ended at {@code at}. */
    Instant stoppedCountingBy(Instant at) {
        return runningSince == null ? changedAt : runningSince.plusSeconds(secondsAt(at) - (long) seconds);
    }
}
