package dev.iainkirkham.mental_planner_backend.categories;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ImportantCategoriesRepository extends JpaRepository<ImportantCategories, String> {

    /** Holds off other changes to this user's list, like {@link CategoryColorsRepository#lockColorsOf}. */
    @Query(value = "SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('important_categories:' || :userId, 0))", nativeQuery = true)
    int lockCategoriesOf(String userId);
}
