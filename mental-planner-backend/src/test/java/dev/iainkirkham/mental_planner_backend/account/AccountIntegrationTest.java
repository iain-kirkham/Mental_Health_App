package dev.iainkirkham.mental_planner_backend.account;

import dev.iainkirkham.mental_planner_backend.config.TestAuthenticationConfig;
import dev.iainkirkham.mental_planner_backend.config.TestSecurityConfiguration;
import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Uses a server of its own, as it goes on refusing the test user for a while. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@Import({TestcontainersConfiguration.class, TestAuthenticationConfig.class, TestSecurityConfiguration.class})
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
class AccountIntegrationTest {

    private static final String USER = TestAuthenticationConfig.TEST_USER_ID;
    private static final String OTHER = "someone_else";

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private void addOneOfEverythingFor(String userId) {
        Long taskId = jdbcTemplate.queryForObject(
                "INSERT INTO task (title, scheduled_date, user_id) VALUES ('Plan', '2025-12-01', ?) RETURNING id", Long.class, userId);
        jdbcTemplate.update("INSERT INTO subtask (task_id, title) VALUES (?, 'Step')", taskId);
        Long entryId = jdbcTemplate.queryForObject(
                "INSERT INTO task_time_entry (task_id, user_id, started_at, ended_at, minutes, entry_date, source) "
                        + "VALUES (?, ?, now(), now(), 5, '2025-12-01', 'STOPWATCH') RETURNING id", Long.class, taskId, userId);
        jdbcTemplate.update("INSERT INTO timer_run (user_id, run_key, source, task_id, entry_date, started_at, seconds, changed_at, "
                + "counted_minutes, entry_id, revision) VALUES (?, 'run', 'STOPWATCH', ?, '2025-12-01', now(), 300, now(), 5, ?, 1)",
                userId, taskId, entryId);
        jdbcTemplate.update("INSERT INTO mood_entry (mood_score, date_time, user_id) VALUES (3, now(), ?)", userId);
        jdbcTemplate.update("INSERT INTO mood_consent (user_id, given_at) VALUES (?, now())", userId);
        jdbcTemplate.update("INSERT INTO category_colors (user_id, colors) VALUES (?, '{}')", userId);
        jdbcTemplate.update("INSERT INTO user_encryption_keys (user_id, wrapped_dek) VALUES (?, 'key')", userId);
    }

    private int rows(String table, String userId) {
        return jdbcTemplate.queryForObject("SELECT count(*) FROM " + table + " WHERE user_id = ?", Integer.class, userId);
    }

    @Test
    void deletesEverythingOfTheUsersAndRefusesTheirOtherDevices() {
        // From the database itself, so that a table added later can't be forgotten.
        List<String> tables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'", String.class);
        assertThat(tables).hasSizeGreaterThanOrEqualTo(7);
        addOneOfEverythingFor(USER);
        addOneOfEverythingFor(OTHER);
        assertThat(tables).allSatisfy(table -> assertThat(rows(table, USER)).as(table).isEqualTo(1));

        assertThat(delete()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(tables).allSatisfy(table -> {
            assertThat(rows(table, USER)).as(table).isZero();
            assertThat(rows(table, OTHER)).as(table).isEqualTo(1);
        });
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM subtask", Integer.class)).isEqualTo(1);

        assertThat(restTemplate.getForEntity("/api/tasks?date=2025-12-01", String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(delete()).as("trying again").isEqualTo(HttpStatus.NO_CONTENT);
    }

    private HttpStatusCode delete() {
        return restTemplate.exchange("/api/account", HttpMethod.DELETE, null, Void.class).getStatusCode();
    }
}
