package dev.iainkirkham.mental_planner_backend.mood;

/** The user hasn't agreed to their mood entries being stored, or has withdrawn that. */
public class MoodConsentRequiredException extends RuntimeException {

    public MoodConsentRequiredException() {
        super("Agree to your mood entries being stored before saving one.");
    }
}
