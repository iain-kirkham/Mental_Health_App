package dev.iainkirkham.mental_planner_backend.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Re-wraps every user's data key under the current master key while a previous one is
 * configured ({@code APP_MASTER_KEY_PREVIOUS}). The data keys themselves don't change, so no
 * encrypted field has to be rewritten.
 * <p>
 * Safe to run more than once, and to interrupt: a key that already opens with the current
 * master key is left alone, and {@link UserDataKeyService} can read keys under either one
 * until the previous key is removed. See "Replacing the master key" in
 * docs/security/data-at-rest-encryption-plan.md.
 */
@Component
public class MasterKeyRotationRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(MasterKeyRotationRunner.class);

    private final JdbcTemplate jdbcTemplate;
    private final EncryptionService encryptionService;
    private final MasterKeyProvider masterKeyProvider;

    public MasterKeyRotationRunner(JdbcTemplate jdbcTemplate,
                                   EncryptionService encryptionService,
                                   MasterKeyProvider masterKeyProvider) {
        this.jdbcTemplate = jdbcTemplate;
        this.encryptionService = encryptionService;
        this.masterKeyProvider = masterKeyProvider;
    }

    @Override
    public void run(ApplicationArguments args) {
        masterKeyProvider.getPreviousMasterKey().ifPresent(this::rewrapAll);
    }

    private void rewrapAll(SecretKey previousKey) {
        SecretKey currentKey = masterKeyProvider.getMasterKey();
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT user_id, wrapped_dek FROM user_encryption_keys");

        int rewrapped = 0;
        int alreadyCurrent = 0;
        int unreadable = 0;
        for (Map<String, Object> row : rows) {
            String wrapped = (String) row.get("wrapped_dek");

            Optional<byte[]> underCurrent = open(wrapped, currentKey);
            if (underCurrent.isPresent()) {
                Arrays.fill(underCurrent.get(), (byte) 0);
                alreadyCurrent++;
                continue;
            }

            Optional<byte[]> underPrevious = open(wrapped, previousKey);
            if (underPrevious.isEmpty()) {
                unreadable++;
                continue;
            }
            // encrypt() zeroes the raw key bytes once it's done with them.
            jdbcTemplate.update(
                    "UPDATE user_encryption_keys SET wrapped_dek = ? WHERE user_id = ? AND wrapped_dek = ?",
                    encryptionService.encrypt(underPrevious.get(), currentKey), row.get("user_id"), wrapped);
            rewrapped++;
        }

        if (unreadable > 0) {
            log.error("Master key rotation INCOMPLETE: rewrapped={}, already current={}, unreadable={}. " +
                            "The unreadable keys open with neither master key and were left unchanged. " +
                            "Do not discard any master key.",
                    rewrapped, alreadyCurrent, unreadable);
        } else {
            log.warn("Master key rotation complete: rewrapped={}, already current={}, unreadable=0. " +
                            "APP_MASTER_KEY_PREVIOUS can now be removed.",
                    rewrapped, alreadyCurrent);
        }
    }

    private Optional<byte[]> open(String wrapped, SecretKey key) {
        try {
            return Optional.of(encryptionService.decryptToBytes(wrapped, key));
        } catch (EncryptionException wrongKey) {
            return Optional.empty();
        }
    }
}
