package dev.iainkirkham.mental_planner_backend.mood;

import dev.iainkirkham.mental_planner_backend.config.AuthenticationContext;
import dev.iainkirkham.mental_planner_backend.mood.dto.MoodConsentResponseDTO;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/** Keeps whether the authenticated user agrees to their mood entries being stored. */
@Service
@Transactional(readOnly = true)
public class MoodConsentService {

    private final MoodConsentRepository consentRepository;
    private final MoodEntryRepository entryRepository;
    private final AuthenticationContext authenticationContext;

    public MoodConsentService(MoodConsentRepository consentRepository,
                              MoodEntryRepository entryRepository,
                              AuthenticationContext authenticationContext) {
        this.consentRepository = consentRepository;
        this.entryRepository = entryRepository;
        this.authenticationContext = authenticationContext;
    }

    public MoodConsentResponseDTO getConsent() {
        return consentRepository.findById(authenticationContext.getCurrentUserId())
                .map(consent -> new MoodConsentResponseDTO(consent.getGivenAt()))
                .orElseGet(() -> new MoodConsentResponseDTO(null));
    }

    /** Records that the user agrees. Agreeing again keeps the first date. */
    @Transactional
    public MoodConsentResponseDTO give() {
        String userId = authenticationContext.getCurrentUserId();
        consentRepository.lockMoodsOf(userId);
        MoodConsent consent = consentRepository.findById(userId)
                .orElseGet(() -> consentRepository.save(new MoodConsent(userId, Instant.now())));
        return new MoodConsentResponseDTO(consent.getGivenAt());
    }

    /** Withdraws the user's agreement, and permanently deletes all of their mood entries. */
    @Transactional
    public void withdraw() {
        String userId = authenticationContext.getCurrentUserId();
        consentRepository.lockMoodsOf(userId);
        entryRepository.deleteAllOf(userId);
        consentRepository.deleteById(userId);
    }

    /**
     * Call before saving a mood entry, in the same transaction.
     *
     * @throws MoodConsentRequiredException if the user doesn't agree to that
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void require() {
        String userId = authenticationContext.getCurrentUserId();
        consentRepository.lockMoodsOf(userId);
        if (!consentRepository.existsById(userId)) {
            throw new MoodConsentRequiredException();
        }
    }
}
