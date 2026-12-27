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

/** The colours one user has chosen for their categories. */
@Entity
@Table(name = "category_colors")
@Getter
@Setter
@NoArgsConstructor
public class CategoryColors {

    @Id
    @Column(name = "user_id", nullable = false, updatable = false)
    private String userId;

    /** A JSON object of category name to palette index. */
    @Convert(converter = EncryptedStringConverter.class)
    @Column(name = "colors", nullable = false, columnDefinition = "TEXT")
    private String colors;

    public CategoryColors(String userId) {
        this.userId = userId;
    }
}
