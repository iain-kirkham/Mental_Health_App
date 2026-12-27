package dev.iainkirkham.mental_planner_backend.mood;

import dev.iainkirkham.mental_planner_backend.mood.dto.MoodConsentResponseDTO;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST controller for whether the authenticated user agrees to their mood entries being stored. */
@RestController
@RequestMapping("api/mood-consent")
public class MoodConsentController {

    private final MoodConsentService service;

    public MoodConsentController(MoodConsentService service) {
        this.service = service;
    }

    /** @return when the user agreed, if they did, with status 200 (OK) */
    @GetMapping
    public MoodConsentResponseDTO getConsent() {
        return service.getConsent();
    }

    /** Records that the user agrees. */
    @PutMapping
    public MoodConsentResponseDTO give() {
        return service.give();
    }

    /** Withdraws the user's agreement, which permanently deletes all of their mood entries. */
    @DeleteMapping
    public ResponseEntity<Void> withdraw() {
        service.withdraw();
        return ResponseEntity.noContent().build();
    }
}
