package dev.iainkirkham.mental_planner_backend.account;

import dev.iainkirkham.mental_planner_backend.config.AuthenticationContext;
import dev.iainkirkham.mental_planner_backend.security.UserDataKeyCache;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Deletes everything stored for a user. Their sign-in belongs to Clerk. */
@Service
public class AccountService {

    /** Every table with a user_id. Subtasks go with their Tasks. AccountIntegrationTest checks this. */
    private static final List<String> TABLES = List.of(
            "timer_run", "task_time_entry", "task", "category_colors", "important_categories", "user_encryption_keys");

    private final JdbcTemplate jdbcTemplate;
    private final AuthenticationContext authenticationContext;
    private final RecentlyDeletedAccounts recentlyDeleted;
    private final UserDataKeyCache keyCache;

    public AccountService(JdbcTemplate jdbcTemplate,
                          AuthenticationContext authenticationContext,
                          RecentlyDeletedAccounts recentlyDeleted,
                          UserDataKeyCache keyCache) {
        this.jdbcTemplate = jdbcTemplate;
        this.authenticationContext = authenticationContext;
        this.recentlyDeleted = recentlyDeleted;
        this.keyCache = keyCache;
    }

    /** Permanently deletes all of the authenticated user's data. Doing it again changes nothing. */
    @Transactional
    public void deleteData() {
        deleteData(authenticationContext.getCurrentUserId());
    }

    /** The same for any user, so the caller must have checked that their account is really gone. */
    @Transactional
    public void deleteData(String userId) {
        recentlyDeleted.add(userId); // first, so nothing new is saved meanwhile
        TABLES.forEach(table -> jdbcTemplate.update("DELETE FROM " + table + " WHERE user_id = ?", userId));
        keyCache.remove(userId);
    }
}
