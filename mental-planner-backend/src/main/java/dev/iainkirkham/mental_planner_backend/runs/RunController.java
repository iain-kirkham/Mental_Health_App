package dev.iainkirkham.mental_planner_backend.runs;

import dev.iainkirkham.mental_planner_backend.runs.dto.RunRequestDTO;
import dev.iainkirkham.mental_planner_backend.runs.dto.RunResponseDTO;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * REST controller for the authenticated user's Runs.
 */
@RestController
@RequestMapping("api/runs")
public class RunController {

    private final RunService runService;

    public RunController(RunService runService) {
        this.runService = runService;
    }

    /**
     * Retrieves the Run that is going or paused, whichever device started it.
     *
     * @return the Run with status 200 (OK), or 204 (No Content) if there is none
     */
    @GetMapping("/current")
    public ResponseEntity<RunResponseDTO> getCurrentRun() {
        return runService.getCurrentRun().map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
    }

    /**
     * Saves a Run as a device last left it. Sending the same thing again changes nothing.
     *
     * @param runKey the key the device gave the Run when it started
     * @param requestDTO how the device left it
     * @return the Run as it now stands with status 200 (OK)
     */
    @PutMapping("/{runKey}")
    public ResponseEntity<RunResponseDTO> saveRun(@PathVariable String runKey, @RequestBody @Valid RunRequestDTO requestDTO) {
        return ResponseEntity.ok(runService.saveRun(runKey, requestDTO));
    }
}
