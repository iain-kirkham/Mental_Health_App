package dev.iainkirkham.mental_planner_backend.sampledata;

import jakarta.validation.constraints.NotNull;

import java.time.ZoneId;

/** @param timeZone the user's time zone, so the sample days and times are theirs, e.g. "Europe/London" */
public record SampleDataRequestDTO(@NotNull(message = "timeZone is required") ZoneId timeZone) {
}
