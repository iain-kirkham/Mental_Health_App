package dev.iainkirkham.mental_planner_backend.categories;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CategoryColorsRepository extends JpaRepository<CategoryColors, String> {

    /**
     * Waits until no other request is changing this user's colours, and holds the others off until
     * the transaction ends. A row lock wouldn't do, as the first change has no row yet.
     */
    @Query(value = "SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('category_colors:' || :userId, 0))", nativeQuery = true)
    int lockColorsOf(String userId);
}
