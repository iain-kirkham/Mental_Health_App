package dev.iainkirkham.mental_planner_backend.sampledata;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST controller for filling a demo account with something to look at. */
@RestController
@RequestMapping("api/sample-data")
public class SampleDataController {

    private final SampleDataService service;

    public SampleDataController(SampleDataService service) {
        this.service = service;
    }

    /**
     * Adds sample Tasks and time history for the user, unless they already have any Tasks.
     *
     * @return status 204 (No Content)
     */
    @PostMapping
    public ResponseEntity<Void> addSampleData(@RequestBody @Valid SampleDataRequestDTO request) {
        service.addIfEmpty(request.timeZone());
        return ResponseEntity.noContent().build();
    }
}
