package dev.iainkirkham.mental_planner_backend.categories;

import dev.iainkirkham.mental_planner_backend.security.EncryptedStringConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** The categories whose Tasks one user always counts as important. */
@Entity
@Table(name = "important_categories")
@Getter
@Setter
@NoArgsConstructor
public class ImportantCategories {

    @Id
    @Column(name = "user_id", nullable = false, updatable = false)
    private String userId;

    /** A JSON array of category names. */
    @Convert(converter = EncryptedStringConverter.class)
    @Column(name = "categories", nullable = false, columnDefinition = "TEXT")
    private String categories;

    public ImportantCategories(String userId) {
        this.userId = userId;
    }
}
