package dev.iainkirkham.mental_planner_backend.mood;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MoodConsentRepository extends JpaRepository<MoodConsent, String> {

    /**
     * Holds off other changes to this user's consent and mood entries until the transaction ends.
     * Otherwise an entry could be saved just as the user withdraws, and outlive that.
     */
    @Query(value = "SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('mood_consent:' || :userId, 0))", nativeQuery = true)
    int lockMoodsOf(String userId);
}
