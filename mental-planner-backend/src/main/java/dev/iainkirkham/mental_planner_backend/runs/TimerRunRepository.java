package dev.iainkirkham.mental_planner_backend.runs;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface TimerRunRepository extends JpaRepository<TimerRun, Long> {

    Optional<TimerRun> findByUserIdAndRunKey(String userId, String runKey);

    /** The user's Runs that aren't over: at most one, except while a new one is being saved. */
    List<TimerRun> findByUserIdAndEndedAtIsNull(String userId);

    /**
     * Waits until no other request is changing this user's Runs, and holds the others off until the
     * transaction ends. A row lock wouldn't do, as a new Run has no row yet.
     */
    @Query(value = "SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(:userId, 0))", nativeQuery = true)
    int lockRunsOf(String userId);
}
