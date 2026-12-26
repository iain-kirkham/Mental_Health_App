package dev.iainkirkham.mental_planner_backend.runs.dto;

import dev.iainkirkham.mental_planner_backend.timeentries.TimeEntrySource;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;

/** A Run as a device last left it. */
@Data
@NoArgsConstructor
public class RunRequestDTO {

    @NotNull(message = "source is required")
    private TimeEntrySource source;

    private Long taskId;

    @Min(value = 1, message = "lengthMinutes must be at least 1")
    private Integer lengthMinutes;

    @NotNull(message = "entryDate is required")
    private LocalDate entryDate;

    @NotNull(message = "startedAt is required")
    private Instant startedAt;

    /** When the current unpaused stretch began; null if paused or over. */
    private Instant runningSince;

    /** Time from the stretches before the current one, or all of it once the Run is over. */
    @NotNull(message = "seconds is required")
    @Min(value = 0, message = "seconds must not be negative")
    private Integer seconds;

    /** When the user last did something to it. */
    @NotNull(message = "changedAt is required")
    private Instant changedAt;

    /** Set once the Run is over. */
    private Instant endedAt;

    /**
     * It ended by reaching its full length, not because the user did anything. That is ignored
     * unless {@link #revision} is the latest, as they may have paused or ended it elsewhere.
     */
    private boolean automatic;

    /** The last revision this device has seen; 0 if none. */
    private int revision;

    /** Minutes added to the Task before the server kept track of Runs. */
    @Min(value = 0, message = "alreadyCounted must not be negative")
    private int alreadyCounted;

    @AssertTrue(message = "source must be STOPWATCH or FOCUS")
    public boolean isSourceARun() {
        return source != TimeEntrySource.MANUAL;
    }
}
