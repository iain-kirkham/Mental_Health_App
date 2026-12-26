package dev.iainkirkham.mental_planner_backend.runs;

import dev.iainkirkham.mental_planner_backend.config.TestAuthenticationConfig;
import dev.iainkirkham.mental_planner_backend.config.TestSecurityConfiguration;
import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import dev.iainkirkham.mental_planner_backend.runs.dto.RunRequestDTO;
import dev.iainkirkham.mental_planner_backend.runs.dto.RunResponseDTO;
import dev.iainkirkham.mental_planner_backend.tasks.Task;
import dev.iainkirkham.mental_planner_backend.tasks.TaskRepository;
import dev.iainkirkham.mental_planner_backend.timeentries.TaskTimeEntry;
import dev.iainkirkham.mental_planner_backend.timeentries.TaskTimeEntryRepository;
import dev.iainkirkham.mental_planner_backend.timeentries.TimeEntrySource;
import dev.iainkirkham.mental_planner_backend.timeentries.dto.TaskTimeEntryRequestDTO;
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
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

/**
 * What the server makes of Runs as devices report them. Times are minutes after 09:00.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@Import({TestcontainersConfiguration.class, TestAuthenticationConfig.class, TestSecurityConfiguration.class})
@ActiveProfiles("test")
class RunIntegrationTest {

    private static final LocalDate DATE = LocalDate.parse("2025-12-01");

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private TimerRunRepository runRepository;
    @Autowired
    private TaskRepository taskRepository;
    @Autowired
    private TaskTimeEntryRepository entryRepository;

    private Long taskId;

    @BeforeEach
    void setUp() {
        cleanUp();
        taskId = createTask(TestAuthenticationConfig.TEST_USER_ID);
    }

    @AfterEach
    void cleanUp() {
        runRepository.deleteAll();
        entryRepository.deleteAll();
        taskRepository.deleteAll();
    }

    private Long createTask(String userId) {
        Task task = new Task();
        task.setTitle("Write report");
        task.setScheduledDate(DATE);
        task.setUserId(userId);
        return taskRepository.save(task).getId();
    }

    private static Instant at(int minute) {
        return Instant.parse("2025-12-01T09:00:00Z").plusSeconds(minute * 60L);
    }

    private RunRequestDTO paused(int startedAt, int changedAt, int minutes) {
        RunRequestDTO run = new RunRequestDTO();
        run.setSource(TimeEntrySource.STOPWATCH);
        run.setTaskId(taskId);
        run.setEntryDate(DATE);
        run.setStartedAt(at(startedAt));
        run.setChangedAt(at(changedAt));
        run.setSeconds(minutes * 60);
        return run;
    }

    private RunRequestDTO running(int startedAt, int since, int minutesBefore) {
        RunRequestDTO run = paused(startedAt, since, minutesBefore);
        run.setRunningSince(at(since));
        return run;
    }

    private RunRequestDTO ended(int startedAt, int endedAt, int minutes) {
        RunRequestDTO run = paused(startedAt, endedAt, minutes);
        run.setEndedAt(at(endedAt));
        return run;
    }

    private static RunRequestDTO focus(RunRequestDTO run) {
        run.setSource(TimeEntrySource.FOCUS);
        run.setLengthMinutes(25);
        return run;
    }

    private RunRequestDTO ranOut(int startedAt, int seenRevision) {
        RunRequestDTO run = focus(ended(startedAt, startedAt + 25, 25));
        run.setAutomatic(true);
        run.setRevision(seenRevision);
        return run;
    }

    private RunResponseDTO save(String key, RunRequestDTO run) {
        ResponseEntity<RunResponseDTO> response = restTemplate.exchange(
                "/api/runs/" + key, HttpMethod.PUT, new HttpEntity<>(run), RunResponseDTO.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private RunResponseDTO current() {
        return restTemplate.getForObject("/api/runs/current", RunResponseDTO.class);
    }

    private int actualMinutes() {
        return taskRepository.findById(taskId).orElseThrow().getActualMinutes();
    }

    private List<Integer> entryMinutes() {
        return entryRepository.findAll().stream().map(TaskTimeEntry::getMinutes).sorted().toList();
    }

    @Test
    void countsEachStretchOnce_andLeavesOneEntry() {
        save("a", running(0, 0, 0));
        assertThat(current().runKey()).isEqualTo("a");
        save("a", paused(0, 10, 10));
        assertThat(actualMinutes()).isEqualTo(10);
        assertThat(entryMinutes()).isEmpty();
        save("a", running(0, 20, 10));
        RunResponseDTO over = save("a", ended(0, 25, 15));

        assertThat(actualMinutes()).isEqualTo(15);
        assertThat(entryRepository.findAll())
                .extracting(TaskTimeEntry::getId, TaskTimeEntry::getTaskId, TaskTimeEntry::getMinutes, TaskTimeEntry::getSource,
                        TaskTimeEntry::getEntryDate, TaskTimeEntry::getStartedAt, TaskTimeEntry::getEndedAt)
                .containsExactly(tuple(over.entryId(), taskId, 15, TimeEntrySource.STOPWATCH, DATE, at(0), at(25)));
        assertThat(current()).isNull();
    }

    @Test
    void hearingTheSameThingAgainChangesNothing() {
        RunResponseDTO first = save("a", paused(0, 10, 10));
        assertThat(save("a", paused(0, 10, 10))).isEqualTo(first);
        RunResponseDTO over = save("a", ended(0, 25, 25));
        assertThat(save("a", ended(0, 25, 25))).isEqualTo(over);

        assertThat(actualMinutes()).isEqualTo(25);
        assertThat(entryMinutes()).containsExactly(25);
    }

    @Test
    void anEarlierActionArrivingLateDoesNotUndoALaterOne() {
        save("a", running(0, 0, 0));
        save("a", running(0, 30, 20));
        assertThat(save("a", paused(0, 10, 10)).runningSince()).isEqualTo(at(30));
    }

    @Test
    void leavesNoEntryWhenNoTimeWasTracked() {
        save("a", running(0, 0, 0));
        assertThat(save("a", ended(0, 0, 0)).entryId()).isNull();
        assertThat(entryMinutes()).isEmpty();
        assertThat(current()).isNull();
    }

    @Test
    void doesNotCountMinutesAddedBeforeItKeptTrack() {
        RunRequestDTO run = ended(0, 30, 30);
        run.setAlreadyCounted(20);
        save("a", run);

        assertThat(actualMinutes()).isEqualTo(10);
        assertThat(entryMinutes()).containsExactly(30);
    }

    @Test
    void startingOnAnotherDeviceEndsTheRunHere() {
        save("laptop", running(0, 0, 0));
        save("phone", running(12, 12, 0));

        assertThat(current().runKey()).isEqualTo("phone");
        assertThat(entryMinutes()).containsExactly(12);
        assertThat(actualMinutes()).isEqualTo(12);
        // The laptop finds out when it next says anything.
        assertThat(save("laptop", running(0, 0, 0)).endedAt()).isEqualTo(at(12));
        assertThat(current().runKey()).isEqualTo("phone");
    }

    @Test
    void anInterruptedFocusSessionIsNeverLongerThanItsLength() {
        save("laptop", focus(running(0, 0, 0)));
        save("phone", running(60, 60, 0));

        assertThat(entryRepository.findAll())
                .extracting(TaskTimeEntry::getMinutes, TaskTimeEntry::getEndedAt).containsExactly(tuple(25, at(25)));
    }

    @Test
    void aRunStartedEarlierWhileOfflineDoesNotReplaceTheCurrentOne() {
        save("phone", running(30, 30, 0));
        assertThat(save("laptop", running(0, 0, 0)).endedAt()).isEqualTo(at(30));

        assertThat(current().runKey()).isEqualTo("phone");
        assertThat(entryMinutes()).containsExactly(30);
    }

    @Test
    void keepsAnOverlappingRunFinishedWhileOffline() {
        save("phone", running(10, 10, 0));
        save("laptop", ended(0, 60, 60));

        assertThat(current().runKey()).isEqualTo("phone");
        assertThat(entryMinutes()).containsExactly(60);
    }

    @Test
    void aSessionThatRanOutUnattendedDoesNotOverruleWhatHappenedElsewhere() {
        RunResponseDTO started = save("a", focus(running(0, 0, 0)));
        save("a", focus(paused(0, 10, 10))); // paused on the phone, and the laptop didn't hear of it
        RunResponseDTO reply = save("a", ranOut(0, started.revision()));
        assertThat(reply.endedAt()).isNull();
        assertThat(reply.seconds()).isEqualTo(600);

        save("a", focus(ended(0, 11, 10)));
        save("a", ranOut(0, started.revision()));
        assertThat(actualMinutes()).isEqualTo(10);
        assertThat(entryMinutes()).containsExactly(10);
    }

    @Test
    void aSessionThatRanOutIsRecordedOnceWhenTwoDevicesNotice() {
        RunResponseDTO started = save("a", focus(running(0, 0, 0)));
        RunResponseDTO laptop = save("a", ranOut(0, started.revision()));
        RunResponseDTO phone = save("a", ranOut(0, started.revision()));

        assertThat(phone.entryId()).isNotNull().isEqualTo(laptop.entryId());
        assertThat(actualMinutes()).isEqualTo(25);
        assertThat(entryMinutes()).containsExactly(25);
    }

    @Test
    void keepsTheLongerTimeWhenARunWasEndedOnTwoDevices() {
        save("a", running(0, 0, 0));
        save("a", ended(0, 10, 10));
        RunResponseDTO over = save("a", ended(0, 20, 20));
        save("a", ended(0, 15, 15));

        assertThat(actualMinutes()).isEqualTo(20);
        assertThat(entryMinutes()).containsExactly(20);
        entryRepository.deleteById(over.entryId());
        save("a", ended(0, 40, 40));
        assertThat(entryMinutes()).isEmpty(); // it was deleted from the history, so stays deleted
        assertThat(actualMinutes()).isEqualTo(20);
    }

    @Test
    void keepsTheTimeWhenTheTaskIsGone() {
        save("a", paused(0, 10, 10));
        taskRepository.deleteById(taskId);
        save("a", ended(0, 20, 20));

        assertThat(entryRepository.findAll())
                .extracting(TaskTimeEntry::getTaskId, TaskTimeEntry::getMinutes).containsExactly(tuple(null, 20));
    }

    @Test
    void cannotAddTimeToSomeoneElsesTask() {
        Long theirs = createTask("user_someone_else");
        RunRequestDTO run = ended(0, 20, 20);
        run.setTaskId(theirs);

        assertThat(save("a", run).taskId()).isNull();
        assertThat(taskRepository.findById(theirs).orElseThrow().getActualMinutes()).isZero();
    }

    @Test
    void doesNotShowSomeoneElsesRun() {
        save("a", running(0, 0, 0));
        TimerRun run = runRepository.findAll().getFirst();
        run.setUserId("user_someone_else");
        runRepository.save(run);

        assertThat(restTemplate.getForEntity("/api/runs/current", RunResponseDTO.class).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        save("a", running(5, 5, 0)); // the same key is a different Run
        assertThat(runRepository.findAll()).hasSize(2).filteredOn(TimerRun::isOver).isEmpty();
    }

    @Test
    void losesNothingWhenTimeIsAddedFromSeveralPlacesAtOnce() {
        TaskTimeEntryRequestDTO manual = new TaskTimeEntryRequestDTO();
        manual.setTaskId(taskId);
        manual.setMinutes(1);
        manual.setEntryDate(DATE);
        manual.setSource(TimeEntrySource.MANUAL);

        IntStream.range(0, 40).parallel().forEach(i -> {
            if (i % 2 == 0) {
                assertThat(restTemplate.postForEntity("/api/time-entries", manual, String.class).getStatusCode())
                        .isEqualTo(HttpStatus.CREATED);
            } else {
                save("run-" + i / 4, ended(0, 10, 10)); // each of these ten is sent twice
            }
        });

        assertThat(actualMinutes()).isEqualTo(20 + 100);
        assertThat(entryMinutes()).hasSize(30);
    }

    @Test
    void rejectsAManualEntryAsARun() {
        RunRequestDTO run = ended(0, 10, 10);
        run.setSource(TimeEntrySource.MANUAL);
        assertThat(restTemplate.exchange("/api/runs/a", HttpMethod.PUT, new HttpEntity<>(run), String.class).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }
}
