package dev.iainkirkham.mental_planner_backend.mood;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** A user's agreement to their mood entries being stored. There is no row without one. */
@Entity
@Table(name = "mood_consent")
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class MoodConsent {

    @Id
    @Column(name = "user_id", nullable = false, updatable = false)
    private String userId;

    @Column(name = "given_at", nullable = false, updatable = false)
    private Instant givenAt;
}
