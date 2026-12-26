package dev.iainkirkham.mental_planner_backend.runs.dto;

import dev.iainkirkham.mental_planner_backend.timeentries.TimeEntrySource;

import java.time.Instant;

/**
 * A Run as the server has it, which may not be how the device asking last left it.
 *
 * @param countedMinutes how much of it is included in the Task's Actual minutes
 * @param entryId the TaskTimeEntry it left, if any
 */
public record RunResponseDTO(
        String runKey,
        TimeEntrySource source,
        Long taskId,
        Integer lengthMinutes,
        Instant startedAt,
        Instant runningSince,
        int seconds,
        Instant changedAt,
        Instant endedAt,
        int countedMinutes,
        Long entryId,
        int revision) {
}
