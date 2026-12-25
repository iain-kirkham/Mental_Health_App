package dev.iainkirkham.mental_planner_backend.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.Optional;

/**
 * Loads the application master key (KEK) used to wrap/unwrap per-user data encryption keys.
 * The KEK is never persisted to the database - it is read once from an environment variable
 * (a Heroku Config Var in production, {@code APP_MASTER_KEY} locally) and held only in memory
 * for the life of the process. While the key is being replaced, the one it replaces is also
 * loaded, from {@code APP_MASTER_KEY_PREVIOUS}. See docs/security/data-at-rest-encryption-plan.md.
 */
@Component
public class MasterKeyProvider {

    private static final int REQUIRED_KEY_LENGTH_BYTES = 32;

    private final SecretKey masterKey;
    private final SecretKey previousMasterKey;

    public MasterKeyProvider(@Value("${app.encryption.master-key:}") String base64MasterKey,
                             @Value("${app.encryption.previous-master-key:}") String base64PreviousMasterKey) {
        this.masterKey = decode("APP_MASTER_KEY", base64MasterKey);
        this.previousMasterKey = base64PreviousMasterKey == null || base64PreviousMasterKey.isBlank()
                ? null
                : decode("APP_MASTER_KEY_PREVIOUS", base64PreviousMasterKey);
    }

    public SecretKey getMasterKey() {
        return masterKey;
    }

    /** The master key being replaced. Only present during a rotation. */
    public Optional<SecretKey> getPreviousMasterKey() {
        return Optional.ofNullable(previousMasterKey);
    }

    private static SecretKey decode(String name, String base64MasterKey) {
        if (base64MasterKey == null || base64MasterKey.isBlank()) {
            throw new IllegalStateException(
                    name + " is not configured. Generate one with `openssl rand -base64 32` " +
                    "and set it as a Heroku config var / local env var - it must never be committed " +
                    "to source control or stored in the database.");
        }

        byte[] keyBytes;
        try {
            keyBytes = Base64.getDecoder().decode(base64MasterKey);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException(name + " is not valid base64", e);
        }
        if (keyBytes.length != REQUIRED_KEY_LENGTH_BYTES) {
            throw new IllegalStateException(
                    name + " must decode to exactly " + REQUIRED_KEY_LENGTH_BYTES +
                    " bytes (a 256-bit AES key), got " + keyBytes.length);
        }
        try {
            // SecretKeySpec clones keyBytes internally, so zeroing our copy afterward doesn't
            // affect the returned key - see EncryptionService.generateKey().
            return new SecretKeySpec(keyBytes, "AES");
        } finally {
            Arrays.fill(keyBytes, (byte) 0);
        }
    }
}
