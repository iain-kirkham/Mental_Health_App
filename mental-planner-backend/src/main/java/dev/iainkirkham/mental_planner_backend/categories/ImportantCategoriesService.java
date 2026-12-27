package dev.iainkirkham.mental_planner_backend.categories;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.iainkirkham.mental_planner_backend.config.AuthenticationContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.TreeSet;

/** Keeps the categories each user has marked as important. */
@Service
@Transactional(readOnly = true)
public class ImportantCategoriesService {

    private static final TypeReference<TreeSet<String>> CATEGORIES = new TypeReference<>() {
    };

    private final ImportantCategoriesRepository repository;
    private final AuthenticationContext authenticationContext;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public ImportantCategoriesService(ImportantCategoriesRepository repository, AuthenticationContext authenticationContext) {
        this.repository = repository;
        this.authenticationContext = authenticationContext;
    }

    /** The authenticated user's important categories. */
    public Set<String> getCategories() {
        return repository.findById(authenticationContext.getCurrentUserId())
                .map(this::read)
                .orElseGet(TreeSet::new);
    }

    /**
     * Marks one category as important or not, leaving the rest alone.
     *
     * @return all of the user's important categories as they now stand
     */
    @Transactional
    public Set<String> setImportant(String category, boolean important) {
        String userId = authenticationContext.getCurrentUserId();
        repository.lockCategoriesOf(userId);

        ImportantCategories saved = repository.findById(userId).orElseGet(() -> new ImportantCategories(userId));
        Set<String> categories = saved.getCategories() == null ? new TreeSet<>() : read(saved);
        if (important) {
            categories.add(category);
        } else {
            categories.remove(category);
        }
        saved.setCategories(write(categories));
        repository.save(saved);
        return categories;
    }

    private Set<String> read(ImportantCategories saved) {
        try {
            return objectMapper.readValue(saved.getCategories(), CATEGORIES);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Saved important categories are not valid JSON", e);
        }
    }

    private String write(Set<String> categories) {
        try {
            return objectMapper.writeValueAsString(categories);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Important categories can't be written as JSON", e);
        }
    }
}
