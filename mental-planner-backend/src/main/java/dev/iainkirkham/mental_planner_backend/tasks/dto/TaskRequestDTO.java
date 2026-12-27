package dev.iainkirkham.mental_planner_backend.tasks.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;

/**
 * DTO for incoming task requests (create/update).
 * Excludes id and userId which are managed by the server, and actualMinutes, which has its own
 * request ({@link ActualMinutesRequestDTO}) so that editing a task can't overwrite tracked time.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class TaskRequestDTO {

    @NotBlank(message = "Title is required")
    private String title;

    private String description;

    @NotNull(message = "Scheduled date is required")
    private LocalDate scheduledDate;

    private Instant startTime;

    private Instant endTime;

    private boolean completed;

    private int sortOrder;

    private Integer plannedMinutes;

    private String category;

    private boolean archived;

    private LocalDate dueDate;

    /** Null to work it out from the category. */
    private Boolean important;

    /** Null to work it out from the due date. */
    private Boolean urgent;
}
