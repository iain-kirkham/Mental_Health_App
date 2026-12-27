package dev.iainkirkham.mental_planner_backend.sampledata;

import dev.iainkirkham.mental_planner_backend.categories.CategoryColorsRepository;
import dev.iainkirkham.mental_planner_backend.categories.CategoryColorsService;
import dev.iainkirkham.mental_planner_backend.config.AuthenticationContext;
import dev.iainkirkham.mental_planner_backend.subtasks.Subtask;
import dev.iainkirkham.mental_planner_backend.subtasks.SubtaskRepository;
import dev.iainkirkham.mental_planner_backend.tasks.Task;
import dev.iainkirkham.mental_planner_backend.tasks.TaskPriority;
import dev.iainkirkham.mental_planner_backend.tasks.TaskRepository;
import dev.iainkirkham.mental_planner_backend.timeentries.EnergyRating;
import dev.iainkirkham.mental_planner_backend.timeentries.TaskTimeEntry;
import dev.iainkirkham.mental_planner_backend.timeentries.TaskTimeEntryRepository;
import dev.iainkirkham.mental_planner_backend.timeentries.TimeEntrySource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static dev.iainkirkham.mental_planner_backend.tasks.TaskPriority.HIGH;
import static dev.iainkirkham.mental_planner_backend.tasks.TaskPriority.LOW;
import static dev.iainkirkham.mental_planner_backend.tasks.TaskPriority.NORMAL;
import static dev.iainkirkham.mental_planner_backend.tasks.TaskPriority.URGENT;

/** Fills a new demo account with a believable fortnight, so there is something to look at. */
@Service
public class SampleDataService {

    /** Positions in the frontend's palette, CHANNEL_COLORS. */
    private static final Map<String, Integer> COLORS = Map.of("work", 2, "home", 4, "health", 1, "learning", 0);

    /** The sample Tasks, by days from today. The days either side fill the week whichever day it is. */
    private static final List<Sample> SAMPLES = List.of(
            done(-6, "Plan the week", "work", 30, 25),
            done(-6, "Long walk by the canal", "health", 60, 75),
            done(-5, "Reply to the design feedback", "work", 45, 55),
            done(-5, "Book a dentist appointment", "health", 10, 5),
            done(-4, "Draft the project proposal", "work", 90, 110),
            done(-4, "Put a wash on", "home", 10, 10),
            done(-3, "Watch the accessibility talk", "learning", 45, 45),
            done(-3, "Pay the electricity bill", "home", 10, 15),
            done(-2, "Tidy up the proposal", "work", 60, 50),
            done(-2, "Gym", "health", 45, 40),
            done(-1, "Prepare the demo slides", "work", 60, 80),
            done(-1, "Practise Spanish", "learning", 25, 25),

            new Sample(0, "Check today's calendar", "work", NORMAL, 10, true, null, 0),
            new Sample(0, "Finish the presentation", "work", URGENT, 90, false, LocalTime.of(10, 0), 0)
                    .about("Aim for good enough. The last one took longer than planned, so start with the hardest slide.")
                    .steps("Outline the main points", "Add the screenshots", "Practise it once out loud"),
            new Sample(0, "Lunch away from the desk", "health", NORMAL, 45, false, LocalTime.of(12, 30), 0),
            new Sample(0, "Sort the inbox", "work", LOW, 25, false, LocalTime.of(14, 0), 0),
            new Sample(0, "Food shop", "home", HIGH, 40, false, null, 0)
                    .steps("Write the list", "Remember the bags"),

            planned(1, "Give the presentation", "work", HIGH, 60, LocalTime.of(11, 0)),
            planned(1, "Practise Spanish", "learning", NORMAL, 25, null),
            planned(2, "Write up the meeting notes", "work", NORMAL, 30, null),
            planned(2, "Call the garage", "home", HIGH, 15, null),
            planned(3, "Gym", "health", NORMAL, 45, LocalTime.of(17, 30)),
            planned(3, "Read two chapters", "learning", LOW, 40, null),
            planned(4, "Review next month's budget", "home", NORMAL, 30, null),
            planned(5, "Clear out the wardrobe", "home", LOW, 60, null),
            planned(6, "Plan the week", "work", NORMAL, 30, null));

    private final TaskRepository taskRepository;
    private final SubtaskRepository subtaskRepository;
    private final TaskTimeEntryRepository timeEntryRepository;
    private final CategoryColorsRepository categoryColorsRepository;
    private final CategoryColorsService categoryColorsService;
    private final AuthenticationContext authenticationContext;

    public SampleDataService(TaskRepository taskRepository,
                             SubtaskRepository subtaskRepository,
                             TaskTimeEntryRepository timeEntryRepository,
                             CategoryColorsRepository categoryColorsRepository,
                             CategoryColorsService categoryColorsService,
                             AuthenticationContext authenticationContext) {
        this.taskRepository = taskRepository;
        this.subtaskRepository = subtaskRepository;
        this.timeEntryRepository = timeEntryRepository;
        this.categoryColorsRepository = categoryColorsRepository;
        this.categoryColorsService = categoryColorsService;
        this.authenticationContext = authenticationContext;
    }

    /** Adds the sample data for the authenticated user, unless they have any Tasks. Safe to repeat. */
    @Transactional
    public void addIfEmpty(ZoneId zone) {
        String userId = authenticationContext.getCurrentUserId();
        // Taken before looking, so that two requests at once can't both find the account empty.
        categoryColorsRepository.lockColorsOf(userId);
        if (taskRepository.existsByUserId(userId)) {
            return;
        }

        categoryColorsService.changeColors(COLORS);
        LocalDate today = LocalDate.now(zone);
        for (int i = 0; i < SAMPLES.size(); i++) {
            add(SAMPLES.get(i), i, userId, today, zone);
        }
    }

    private void add(Sample sample, int sortOrder, String userId, LocalDate today, ZoneId zone) {
        LocalDate day = today.plusDays(sample.day);
        Task task = new Task();
        task.setUserId(userId);
        task.setTitle(sample.title);
        task.setDescription(sample.description);
        task.setScheduledDate(day);
        task.setCategory(sample.category);
        task.setPriority(sample.priority);
        task.setPlannedMinutes(sample.plannedMinutes);
        task.setCompleted(sample.completed);
        task.setSortOrder(sortOrder);
        if (sample.startsAt != null) {
            Instant start = day.atTime(sample.startsAt).atZone(zone).toInstant();
            task.setStartTime(start);
            task.setEndTime(start.plus(sample.plannedMinutes, ChronoUnit.MINUTES));
        }
        if (sample.trackedMinutes > 0) {
            task.addRunMinutes(sample.trackedMinutes);
        }
        Long taskId = taskRepository.save(task).getId();

        for (int i = 0; i < sample.steps.size(); i++) {
            Subtask subtask = new Subtask();
            subtask.setTaskId(taskId);
            subtask.setTitle(sample.steps.get(i));
            subtask.setCompleted(i == 0);
            subtask.setSortOrder(i);
            subtaskRepository.save(subtask);
        }
        if (sample.trackedMinutes > 0) {
            // Two a day, in the morning and the afternoon, so they never overlap.
            LocalTime startedAt = sortOrder % 2 == 0 ? LocalTime.of(9, 30) : LocalTime.of(14, 0);
            timeEntryRepository.save(focusSession(taskId, userId, sample, day, day.atTime(startedAt).atZone(zone).toInstant()));
        }
    }

    private static TaskTimeEntry focusSession(Long taskId, String userId, Sample sample, LocalDate day, Instant start) {
        TaskTimeEntry entry = new TaskTimeEntry();
        entry.setTaskId(taskId);
        entry.setUserId(userId);
        entry.setEntryDate(day);
        entry.setStartedAt(start);
        entry.setEndedAt(start.plus(sample.trackedMinutes, ChronoUnit.MINUTES));
        entry.setMinutes(sample.trackedMinutes);
        entry.setSource(TimeEntrySource.FOCUS);
        boolean ranOver = sample.trackedMinutes > sample.plannedMinutes;
        entry.setScore((short) (ranOver ? 3 : 4));
        entry.setEnergyRating(ranOver ? EnergyRating.DRAINING : EnergyRating.ENERGIZING);
        entry.setCreatedAt(entry.getEndedAt());
        return entry;
    }

    private static Sample done(int day, String title, String category, int planned, int tracked) {
        return new Sample(day, title, category, NORMAL, planned, true, null, tracked);
    }

    private static Sample planned(int day, String title, String category, TaskPriority priority, int minutes, LocalTime startsAt) {
        return new Sample(day, title, category, priority, minutes, false, startsAt, 0);
    }

    private record Sample(int day, String title, String category, TaskPriority priority, int plannedMinutes, boolean completed,
                          LocalTime startsAt, int trackedMinutes, String description, List<String> steps) {

        Sample(int day, String title, String category, TaskPriority priority, int plannedMinutes, boolean completed,
               LocalTime startsAt, int trackedMinutes) {
            this(day, title, category, priority, plannedMinutes, completed, startsAt, trackedMinutes, null, List.of());
        }

        Sample about(String text) {
            return new Sample(day, title, category, priority, plannedMinutes, completed, startsAt, trackedMinutes, text, steps);
        }

        Sample steps(String... titles) {
            return new Sample(day, title, category, priority, plannedMinutes, completed, startsAt, trackedMinutes, description, List.of(titles));
        }
    }
}
