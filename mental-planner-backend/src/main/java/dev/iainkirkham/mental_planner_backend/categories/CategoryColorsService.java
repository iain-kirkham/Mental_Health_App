package dev.iainkirkham.mental_planner_backend.categories;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.iainkirkham.mental_planner_backend.config.AuthenticationContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.TreeMap;

/** Keeps the colours each user has chosen for their categories. */
@Service
@Transactional(readOnly = true)
public class CategoryColorsService {

    private static final TypeReference<TreeMap<String, Integer>> COLORS = new TypeReference<>() {
    };

    private final CategoryColorsRepository repository;
    private final AuthenticationContext authenticationContext;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public CategoryColorsService(CategoryColorsRepository repository, AuthenticationContext authenticationContext) {
        this.repository = repository;
        this.authenticationContext = authenticationContext;
    }

    /** The authenticated user's chosen colours, by category name. */
    public Map<String, Integer> getColors() {
        return repository.findById(authenticationContext.getCurrentUserId())
                .map(this::read)
                .orElseGet(TreeMap::new);
    }

    /**
     * Applies changes on top of what is saved, so devices don't undo each other's.
     *
     * @param changes category name to palette index, or to null to remove the user's choice
     * @return all of the user's colours as they now stand
     */
    @Transactional
    public Map<String, Integer> changeColors(Map<String, Integer> changes) {
        String userId = authenticationContext.getCurrentUserId();
        repository.lockColorsOf(userId);

        CategoryColors saved = repository.findById(userId).orElseGet(() -> new CategoryColors(userId));
        Map<String, Integer> colors = saved.getColors() == null ? new TreeMap<>() : read(saved);
        changes.forEach((category, color) -> {
            if (color == null) {
                colors.remove(category);
            } else {
                colors.put(category, color);
            }
        });
        saved.setColors(write(colors));
        repository.save(saved);
        return colors;
    }

    private Map<String, Integer> read(CategoryColors saved) {
        try {
            return objectMapper.readValue(saved.getColors(), COLORS);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Saved category colours are not valid JSON", e);
        }
    }

    private String write(Map<String, Integer> colors) {
        try {
            return objectMapper.writeValueAsString(colors);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Category colours can't be written as JSON", e);
        }
    }
}
