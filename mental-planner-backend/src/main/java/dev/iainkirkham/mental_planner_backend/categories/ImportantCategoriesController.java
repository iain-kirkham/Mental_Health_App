package dev.iainkirkham.mental_planner_backend.categories;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Set;

/** REST controller for the categories the authenticated user has marked as important. */
@RestController
@RequestMapping("api/important-categories")
public class ImportantCategoriesController {

    private final ImportantCategoriesService service;

    public ImportantCategoriesController(ImportantCategoriesService service) {
        this.service = service;
    }

    /** @return the names of the important categories, with status 200 (OK) */
    @GetMapping
    public Set<String> getCategories() {
        return service.getCategories();
    }

    /**
     * Marks one category as important or not, leaving the rest alone.
     *
     * @return all of the important categories as they now stand, with status 200 (OK)
     */
    @PutMapping
    public Set<String> setImportant(@RequestBody @Valid ImportantCategoryRequestDTO request) {
        return service.setImportant(request.category(), request.important());
    }
}
