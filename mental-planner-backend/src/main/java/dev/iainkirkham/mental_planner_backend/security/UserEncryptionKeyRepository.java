package dev.iainkirkham.mental_planner_backend.security;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface UserEncryptionKeyRepository extends JpaRepository<UserEncryptionKey, String> {

    /**
     * Saves a user's key unless they already have one. Never use {@code save} for a new key: if
     * another request has just created one, that would replace it, and lose whatever it encrypted.
     */
    @Modifying
    @Query(value = "INSERT INTO user_encryption_keys (user_id, wrapped_dek) VALUES (:userId, :wrappedDek) "
            + "ON CONFLICT (user_id) DO NOTHING", nativeQuery = true)
    void insertIfAbsent(String userId, String wrappedDek);
}
