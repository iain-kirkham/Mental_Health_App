package dev.iainkirkham.mental_planner_backend.categories;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

/** Changes to a user's category colours. Categories that aren't mentioned keep theirs. */
@Data
@NoArgsConstructor
public class CategoryColorsRequestDTO {

    /** Category name to palette index, or to null to go back to the automatic colour. */
    @NotNull(message = "colors is required")
    @Size(max = 500, message = "colors must not have more than 500 categories")
    private Map<
            @NotBlank(message = "category must not be blank") @Size(max = 255, message = "category must not exceed 255 characters") String,
            @Min(value = 0, message = "color must not be negative") @Max(value = 99, message = "color must not exceed 99") Integer> colors;
}
