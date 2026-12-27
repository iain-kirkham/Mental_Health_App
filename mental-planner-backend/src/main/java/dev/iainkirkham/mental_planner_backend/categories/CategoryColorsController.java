package dev.iainkirkham.mental_planner_backend.categories;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** REST controller for the colours the authenticated user has chosen for their categories. */
@RestController
@RequestMapping("api/category-colors")
public class CategoryColorsController {

    private final CategoryColorsService service;

    public CategoryColorsController(CategoryColorsService service) {
        this.service = service;
    }

    /** @return the chosen colours by category name, with status 200 (OK) */
    @GetMapping
    public Map<String, Integer> getColors() {
        return service.getColors();
    }

    /**
     * Changes the colours of the categories given, leaving the rest alone.
     *
     * @return all of the chosen colours as they now stand, with status 200 (OK)
     */
    @PutMapping
    public Map<String, Integer> changeColors(@RequestBody @Valid CategoryColorsRequestDTO request) {
        return service.changeColors(request.getColors());
    }
}
