package dev.iainkirkham.mental_planner_backend.categories;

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
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@Import({TestcontainersConfiguration.class, TestAuthenticationConfig.class, TestSecurityConfiguration.class})
@ActiveProfiles("test")
class ImportantCategoriesIntegrationTest {

    private static final String URL = "/api/important-categories";

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    @AfterEach
    void cleanUp() {
        jdbcTemplate.update("DELETE FROM important_categories");
    }

    private HttpStatusCode set(String category, boolean important) {
        return restTemplate.exchange(URL, HttpMethod.PUT,
                new HttpEntity<>(Map.of("category", category, "important", important)), String.class).getStatusCode();
    }

    private List<?> saved() {
        return restTemplate.getForObject(URL, List.class);
    }

    @Test
    void changesOnlyTheCategoryGiven() {
        assertThat(saved()).isEmpty();
        set("health", true);
        set("study", true);
        set("health", true);
        assertThat(saved()).isEqualTo(List.of("health", "study"));

        set("health", false);
        assertThat(saved()).isEqualTo(List.of("study"));
    }

    @Test
    void keepsEveryChangeWhenSeveralArriveAtOnce() {
        List<HttpStatusCode> replies = IntStream.range(0, 8).parallel().mapToObj(i -> set("category " + i, true)).toList();

        assertThat(replies).containsOnly(HttpStatus.OK);
        assertThat(saved()).hasSize(8);
    }

    @Test
    void encryptsCategoryNames() {
        set("therapy", true);

        assertThat(jdbcTemplate.queryForObject("SELECT categories FROM important_categories", String.class))
                .startsWith("v1:")
                .doesNotContain("therapy");
    }

    @Test
    void refusesInvalidRequests() {
        assertThat(set(" ", true)).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(set("x".repeat(256), true)).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(URL, HttpMethod.PUT, new HttpEntity<>(Map.of("category", "work")), String.class).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(saved()).isEmpty();
    }
}
