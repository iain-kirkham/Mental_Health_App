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
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@Import({TestcontainersConfiguration.class, TestAuthenticationConfig.class, TestSecurityConfiguration.class})
@ActiveProfiles("test")
class CategoryColorsIntegrationTest {

    private static final String URL = "/api/category-colors";

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    @AfterEach
    void cleanUp() {
        jdbcTemplate.update("DELETE FROM category_colors");
    }

    @SuppressWarnings("rawtypes")
    private ResponseEntity<Map> change(Map<String, Integer> colors) {
        return restTemplate.exchange(URL, HttpMethod.PUT, new HttpEntity<>(Map.of("colors", colors)), Map.class);
    }

    private Map<?, ?> saved() {
        return restTemplate.getForObject(URL, Map.class);
    }

    @Test
    void startsWithoutAnyChosenColours() {
        assertThat(saved()).isEmpty();
    }

    @Test
    void changesOnlyTheCategoriesGiven() {
        change(Map.of("work", 3, "home", 1));
        Map<String, Integer> changes = new HashMap<>();
        changes.put("work", null);
        changes.put("garden", 4);

        assertThat(change(changes).getBody()).isEqualTo(Map.of("home", 1, "garden", 4));
        assertThat(saved()).isEqualTo(Map.of("home", 1, "garden", 4));
    }

    @Test
    void keepsEveryChangeWhenSeveralArriveAtOnce() {
        List<HttpStatus> replies = IntStream.range(0, 8).parallel()
                .mapToObj(i -> HttpStatus.valueOf(change(Map.of("category " + i, i)).getStatusCode().value()))
                .toList();

        assertThat(replies).containsOnly(HttpStatus.OK);
        assertThat(saved()).hasSize(8);
    }

    @Test
    void encryptsCategoryNames() {
        change(Map.of("therapy", 2));

        assertThat(jdbcTemplate.queryForObject("SELECT colors FROM category_colors", String.class))
                .startsWith("v1:")
                .doesNotContain("therapy");
    }

    @Test
    void refusesInvalidColoursAndNames() {
        assertThat(change(Map.of("work", -1)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(change(Map.of("x".repeat(256), 1)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(saved()).isEmpty();
    }
}
