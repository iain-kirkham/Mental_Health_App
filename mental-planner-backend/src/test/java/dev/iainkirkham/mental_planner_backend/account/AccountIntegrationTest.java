package dev.iainkirkham.mental_planner_backend.account;

import dev.iainkirkham.mental_planner_backend.config.TestAuthenticationConfig;
import dev.iainkirkham.mental_planner_backend.config.TestSecurityConfiguration;
import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Its server is discarded afterwards, as it goes on refusing the test user that others need. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@Import({TestcontainersConfiguration.class, TestAuthenticationConfig.class, TestSecurityConfiguration.class})
@ActiveProfiles("test")
@DirtiesContext
@TestPropertySource(properties = "clerk.webhook.signing-secret=whsec_" + AccountIntegrationTest.WEBHOOK_KEY)
class AccountIntegrationTest {

    private static final String USER = TestAuthenticationConfig.TEST_USER_ID;
    private static final String OTHER = "someone_else";
    static final String WEBHOOK_KEY = "dGVzdC1vbmx5LXNpZ25pbmcta2V5";

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void startEmpty() {
        jdbcTemplate.execute("TRUNCATE timer_run, task_time_entry, subtask, task, category_colors, important_categories, user_encryption_keys CASCADE");
    }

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
        jdbcTemplate.update("INSERT INTO category_colors (user_id, colors) VALUES (?, '{}')", userId);
        jdbcTemplate.update("INSERT INTO important_categories (user_id, categories) VALUES (?, '[]')", userId);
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
        assertThat(tables).hasSizeGreaterThanOrEqualTo(5);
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

    @Test
    void clerkDeletingAnAccountDeletesOnlyThatUsersData() throws Exception {
        String gone = "user_deleted_in_clerk";
        addOneOfEverythingFor(gone);
        addOneOfEverythingFor(OTHER);
        String event = "{\"type\":\"user.deleted\",\"data\":{\"id\":\"" + gone + "\",\"deleted\":true}}";

        assertThat(sendWebhook(event, "v1,Zm9yZ2Vk")).as("forged").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(rows("task", gone)).isEqualTo(1);

        assertThat(sendWebhook(event, null)).isEqualTo(HttpStatus.NO_CONTENT);
        for (String table : List.of("timer_run", "task_time_entry", "task", "category_colors", "important_categories", "user_encryption_keys")) {
            assertThat(rows(table, gone)).as(table).isZero();
            assertThat(rows(table, OTHER)).as(table).isEqualTo(1);
        }
        assertThat(sendWebhook(event, null)).as("sent twice").isEqualTo(HttpStatus.NO_CONTENT);
    }

    /** Signs it as Clerk would, unless given another signature. */
    private HttpStatusCode sendWebhook(String body, String signature) throws Exception {
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(Base64.getDecoder().decode(WEBHOOK_KEY), "HmacSHA256"));
        byte[] signed = mac.doFinal(("msg_1." + timestamp + "." + body).getBytes(StandardCharsets.UTF_8));
        HttpHeaders headers = new HttpHeaders();
        headers.add("Content-Type", "application/json");
        headers.add("svix-id", "msg_1");
        headers.add("svix-timestamp", timestamp);
        headers.add("svix-signature", signature != null ? signature : "v1," + Base64.getEncoder().encodeToString(signed));
        return restTemplate.exchange("/webhooks/clerk", HttpMethod.POST, new HttpEntity<>(body, headers), Void.class).getStatusCode();
    }

    private HttpStatusCode delete() {
        return restTemplate.exchange("/api/account", HttpMethod.DELETE, null, Void.class).getStatusCode();
    }
}
