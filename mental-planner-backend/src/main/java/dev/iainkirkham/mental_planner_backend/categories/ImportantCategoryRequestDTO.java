package dev.iainkirkham.mental_planner_backend.categories;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Whether one category's Tasks count as important. */
public record ImportantCategoryRequestDTO(
        @NotBlank(message = "category must not be blank")
        @Size(max = 255, message = "category must not exceed 255 characters")
        String category,
        @NotNull(message = "important is required")
        Boolean important) {
}
