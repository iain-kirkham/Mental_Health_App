package dev.iainkirkham.mental_planner_backend.account;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Accounts whose data has just been deleted. A device that is still open keeps a valid token for a
 * short while, and could otherwise save something new for an account that no longer exists.
 */
@Component
public class RecentlyDeletedAccounts {

    /** Comfortably longer than a Clerk session token lasts. */
    private static final Duration REMEMBERED_FOR = Duration.ofMinutes(10);

    private final Map<String, Instant> deletedAt = new ConcurrentHashMap<>();

    public void add(String userId) {
        Instant now = Instant.now();
        deletedAt.values().removeIf(at -> at.plus(REMEMBERED_FOR).isBefore(now));
        deletedAt.put(userId, now);
    }

    public boolean contains(String userId) {
        Instant at = deletedAt.get(userId);
        return at != null && at.plus(REMEMBERED_FOR).isAfter(Instant.now());
    }
}
