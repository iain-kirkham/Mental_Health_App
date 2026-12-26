package dev.iainkirkham.mental_planner_backend.runs;

import dev.iainkirkham.mental_planner_backend.config.AuthenticationContext;
import dev.iainkirkham.mental_planner_backend.runs.dto.RunRequestDTO;
import dev.iainkirkham.mental_planner_backend.runs.dto.RunResponseDTO;
import dev.iainkirkham.mental_planner_backend.tasks.Task;
import dev.iainkirkham.mental_planner_backend.tasks.TaskRepository;
import dev.iainkirkham.mental_planner_backend.timeentries.TaskTimeEntry;
import dev.iainkirkham.mental_planner_backend.timeentries.TaskTimeEntryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

/**
 * Keeps each user's Runs, counting each one's time toward its Task exactly once and leaving one
 * TaskTimeEntry when it ends.
 * <p>
 * Devices may be offline, so what they send can be late, repeated or out of date:
 * <ul>
 *   <li>Time that a user recorded on any device counts, even if the Run has since ended elsewhere.
 *       Of several totals for one Run, the longest is kept.</li>
 *   <li>A Focus session that ran out unattended ends the Run only if nothing happened to it
 *       elsewhere.</li>
 *   <li>Otherwise the user's latest action decides whether a Run is going or paused, and which of
 *       two Runs is the current one. The other ends at that moment.</li>
 * </ul>
 */
@Service
@Transactional(readOnly = true)
public class RunService {

    private final TimerRunRepository runRepository;
    private final TaskRepository taskRepository;
    private final TaskTimeEntryRepository entryRepository;
    private final AuthenticationContext authenticationContext;

    public RunService(TimerRunRepository runRepository,
                      TaskRepository taskRepository,
                      TaskTimeEntryRepository entryRepository,
                      AuthenticationContext authenticationContext) {
        this.runRepository = runRepository;
        this.taskRepository = taskRepository;
        this.entryRepository = entryRepository;
        this.authenticationContext = authenticationContext;
    }

    /** The authenticated user's Run that is going or paused, if there is one. */
    public Optional<RunResponseDTO> getCurrentRun() {
        return runRepository.findByUserIdAndEndedAtIsNull(authenticationContext.getCurrentUserId()).stream()
                .findFirst()
                .map(RunService::toResponse);
    }

    /**
     * Saves a Run as a device last left it, ending any other Run the user has going. A Task that no
     * longer exists is no reason to lose the time, so it is kept without one.
     *
     * @return the Run as it now stands
     */
    @Transactional
    public RunResponseDTO saveRun(String runKey, RunRequestDTO request) {
        String userId = authenticationContext.getCurrentUserId();
        runRepository.lockRunsOf(userId);

        Optional<TimerRun> known = runRepository.findByUserIdAndRunKey(userId, runKey);
        TimerRun run = known.orElseGet(() -> newRun(userId, runKey, request));
        int minutes = toMinutes(request.getSeconds());

        if (known.isPresent() && request.isAutomatic() && (run.isOver() || request.getRevision() != run.getRevision())) {
            return toResponse(run);
        }
        if (run.isOver()) {
            extend(run, minutes, request.getEndedAt() != null ? request.getEndedAt() : request.getChangedAt());
            return toResponse(run);
        }

        Long taskId = request.getTaskId();
        run.setTaskId(taskId != null && taskRepository.existsByIdAndUserId(taskId, userId) ? taskId : null);
        count(run, minutes);
        if (request.getEndedAt() != null) {
            end(run, request.getSeconds(), request.getEndedAt());
        } else if (known.isEmpty() || request.getChangedAt().isAfter(run.getChangedAt())) {
            run.setRunningSince(request.getRunningSince());
            run.setSeconds(request.getSeconds());
            run.setChangedAt(request.getChangedAt());
            run.setRevision(run.getRevision() + 1);
        }
        runRepository.save(run);
        keepOnlyTheLatest(userId);
        return toResponse(run);
    }

    private static TimerRun newRun(String userId, String runKey, RunRequestDTO request) {
        TimerRun run = new TimerRun();
        run.setUserId(userId);
        run.setRunKey(runKey);
        run.setSource(request.getSource());
        run.setLengthMinutes(request.getLengthMinutes());
        run.setEntryDate(request.getEntryDate());
        run.setStartedAt(request.getStartedAt());
        run.setChangedAt(request.getChangedAt());
        run.setCountedMinutes(request.getAlreadyCounted());
        return run;
    }

    private void keepOnlyTheLatest(String userId) {
        TimerRun latest = null;
        for (TimerRun run : runRepository.findByUserIdAndEndedAtIsNull(userId)) {
            if (latest == null) {
                latest = run;
                continue;
            }
            boolean isLater = run.getChangedAt().isAfter(latest.getChangedAt());
            TimerRun interrupted = isLater ? latest : run;
            latest = isLater ? run : latest;
            Instant at = latest.getChangedAt();
            end(interrupted, interrupted.secondsAt(at), interrupted.stoppedCountingBy(at));
        }
    }

    private void end(TimerRun run, int seconds, Instant endedAt) {
        count(run, toMinutes(seconds));
        run.setSeconds(seconds);
        run.setRunningSince(null);
        run.setEndedAt(endedAt);
        run.setRevision(run.getRevision() + 1);
        if (run.getCountedMinutes() == 0) {
            return;
        }

        TaskTimeEntry entry = new TaskTimeEntry();
        entry.setUserId(run.getUserId());
        entry.setTaskId(run.getTaskId());
        entry.setSource(run.getSource());
        entry.setEntryDate(run.getEntryDate());
        entry.setStartedAt(run.getStartedAt());
        entry.setEndedAt(endedAt);
        entry.setMinutes(run.getCountedMinutes());
        run.setEntryId(entryRepository.save(entry).getId());
    }

    /** A device turns out to have recorded more of a Run that is already over. */
    private void extend(TimerRun run, int minutes, Instant endedAt) {
        if (minutes <= run.getCountedMinutes()) {
            return;
        }
        if (run.getCountedMinutes() == 0) {
            end(run, minutes * 60, endedAt);
            return;
        }
        // Without an entry, the user has deleted this Run from their history. Leave it that way.
        if (run.getEntryId() == null) {
            return;
        }
        entryRepository.findByIdAndUserId(run.getEntryId(), run.getUserId()).ifPresent(entry -> {
            count(run, minutes);
            entry.setMinutes(minutes);
            entry.setEndedAt(endedAt);
        });
    }

    /** Adds to the Task whatever part of a Run's {@code minutes} hasn't been added yet. */
    private void count(TimerRun run, int minutes) {
        int uncounted = minutes - run.getCountedMinutes();
        if (uncounted <= 0) {
            return;
        }
        if (run.getTaskId() != null) {
            Task task = taskRepository.findForUpdate(run.getTaskId(), run.getUserId()).orElse(null);
            if (task != null) {
                task.addRunMinutes(uncounted);
            }
        }
        run.setCountedMinutes(minutes);
    }

    private static int toMinutes(int seconds) {
        return Math.round(seconds / 60f);
    }

    private static RunResponseDTO toResponse(TimerRun run) {
        return new RunResponseDTO(run.getRunKey(), run.getSource(), run.getTaskId(), run.getLengthMinutes(),
                run.getStartedAt(), run.getRunningSince(), run.getSeconds(), run.getChangedAt(), run.getEndedAt(),
                run.getCountedMinutes(), run.getEntryId(), run.getRevision());
    }
}
