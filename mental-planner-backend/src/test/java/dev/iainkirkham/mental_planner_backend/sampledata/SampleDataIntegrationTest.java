package dev.iainkirkham.mental_planner_backend.sampledata;

import dev.iainkirkham.mental_planner_backend.config.TestAuthenticationConfig;
import dev.iainkirkham.mental_planner_backend.config.TestSecurityConfiguration;
import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@Import({TestcontainersConfiguration.class, TestAuthenticationConfig.class, TestSecurityConfiguration.class})
@ActiveProfiles("test")
class SampleDataIntegrationTest {

    private static final String ZONE = "Pacific/Auckland";

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    @AfterEach
    void cleanUp() {
        jdbcTemplate.execute("TRUNCATE timer_run, task_time_entry, subtask, task, category_colors, important_categories CASCADE");
    }

    private HttpStatusCode addSampleData(String zone) {
        return restTemplate.postForEntity("/api/sample-data", Map.of("timeZone", zone), String.class).getStatusCode();
    }

    private int count(String table) {
        return jdbcTemplate.queryForObject("SELECT count(*) FROM " + table, Integer.class);
    }

    private List<?> list(String path) {
        return restTemplate.getForObject(path, List.class);
    }

    @Test
    void fillsAnEmptyAccountAroundTheUsersOwnToday() {
        assertThat(addSampleData(ZONE)).isEqualTo(HttpStatus.NO_CONTENT);

        LocalDate today = LocalDate.now(ZoneId.of(ZONE));
        for (int day = -6; day <= 6; day++) {
            assertThat(list("/api/tasks?date=" + today.plusDays(day))).as("day " + day).isNotEmpty();
        }
        assertThat(list("/api/tasks?date=" + today).toString()).contains("Finish the presentation", "Add the screenshots");
        assertThat(restTemplate.getForObject("/api/category-colors", Map.class)).hasSize(4);
        assertThat(list("/api/important-categories")).isEqualTo(List.of("health", "learning"));
        // History only ever in the past, whatever the time is now.
        assertThat(jdbcTemplate.queryForObject("SELECT max(entry_date) FROM task_time_entry", LocalDate.class)).isEqualTo(today.minusDays(1));
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM task t WHERE actual_minutes <> "
                + "(SELECT coalesce(sum(minutes), 0) FROM task_time_entry e WHERE e.task_id = t.id)", Integer.class)).isZero();
    }

    @Test
    void addsItOnlyOnceEvenWhenAskedTwiceAtTheSameTime() {
        Stream.generate(() -> CompletableFuture.supplyAsync(() -> addSampleData(ZONE))).limit(4).toList()
                .forEach(reply -> assertThat(reply.join()).isEqualTo(HttpStatus.NO_CONTENT));

        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM task WHERE sort_order = 0", Integer.class)).isEqualTo(1);
    }

    @Test
    void leavesAnAccountWithTasksAlone() {
        jdbcTemplate.update("INSERT INTO task (title, scheduled_date, user_id, archived) VALUES ('Mine', '2020-01-01', ?, true)",
                TestAuthenticationConfig.TEST_USER_ID);

        assertThat(addSampleData(ZONE)).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(count("task")).isEqualTo(1);
        assertThat(count("category_colors")).isZero();
    }

    @Test
    void refusesATimeZoneThatDoesNotExist() {
        assertThat(addSampleData("Nowhere/Land")).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(count("task")).isZero();
    }
}
