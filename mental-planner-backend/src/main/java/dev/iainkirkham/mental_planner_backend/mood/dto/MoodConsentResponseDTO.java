package dev.iainkirkham.mental_planner_backend.mood.dto;

import java.time.Instant;

/** @param givenAt when the user agreed to their mood entries being stored, or null if they don't */
public record MoodConsentResponseDTO(Instant givenAt) {
}
