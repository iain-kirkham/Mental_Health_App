package dev.iainkirkham.mental_planner_backend.mood;

import dev.iainkirkham.mental_planner_backend.config.TestAuthenticationConfig;
import dev.iainkirkham.mental_planner_backend.config.TestSecurityConfiguration;
import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import dev.iainkirkham.mental_planner_backend.mood.dto.MoodConsentResponseDTO;
import dev.iainkirkham.mental_planner_backend.mood.dto.MoodEntryRequestDTO;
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

import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@Import({TestcontainersConfiguration.class, TestAuthenticationConfig.class, TestSecurityConfiguration.class})
@ActiveProfiles("test")
class MoodConsentIntegrationTest {

    private static final String CONSENT = "/api/mood-consent";

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    @AfterEach
    void cleanUp() {
        jdbcTemplate.update("DELETE FROM mood_entry");
        jdbcTemplate.update("DELETE FROM mood_consent");
    }

    private HttpStatusCode saveMood() {
        MoodEntryRequestDTO entry = new MoodEntryRequestDTO();
        entry.setMoodScore((short) 4);
        entry.setDateTime(Instant.parse("2025-12-01T09:00:00Z"));
        entry.setFactors(List.of("Sleep"));
        entry.setNotes("Slept well");
        return restTemplate.postForEntity("/api/mood", entry, String.class).getStatusCode();
    }

    private Instant givenAt() {
        return restTemplate.getForObject(CONSENT, MoodConsentResponseDTO.class).givenAt();
    }

    private int savedMoods(String userId) {
        return jdbcTemplate.queryForObject("SELECT count(*) FROM mood_entry WHERE user_id = ?", Integer.class, userId);
    }

    @Test
    void savesMoodsOnlyOnceTheUserAgrees() {
        assertThat(givenAt()).isNull();
        assertThat(saveMood()).isEqualTo(HttpStatus.FORBIDDEN);

        restTemplate.put(CONSENT, null);
        assertThat(givenAt()).isNotNull();
        assertThat(saveMood()).isEqualTo(HttpStatus.CREATED);
        assertThat(savedMoods(TestAuthenticationConfig.TEST_USER_ID)).isEqualTo(1);
    }

    @Test
    void agreeingAgainKeepsTheFirstDate() {
        restTemplate.put(CONSENT, null);
        Instant first = givenAt();
        restTemplate.put(CONSENT, null);

        assertThat(givenAt()).isEqualTo(first);
    }

    @Test
    void withdrawingDeletesOnlyThatUsersMoods() {
        restTemplate.put(CONSENT, null);
        saveMood();
        jdbcTemplate.update("INSERT INTO mood_entry (mood_score, date_time, user_id) VALUES (3, now(), 'someone_else')");

        restTemplate.delete(CONSENT);

        assertThat(givenAt()).isNull();
        assertThat(savedMoods(TestAuthenticationConfig.TEST_USER_ID)).isZero();
        assertThat(savedMoods("someone_else")).isEqualTo(1);
        assertThat(saveMood()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void noMoodOutlivesAWithdrawalAtTheSameMoment() {
        for (int i = 0; i < 5; i++) {
            restTemplate.put(CONSENT, null);
            IntStream.range(0, 8).parallel().forEach(request -> {
                if (request == 4) {
                    restTemplate.delete(CONSENT);
                } else {
                    saveMood();
                }
            });

            assertThat(savedMoods(TestAuthenticationConfig.TEST_USER_ID)).isZero();
        }
    }
}
