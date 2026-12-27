package dev.iainkirkham.mental_planner_backend.security;

import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.SecretKey;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Each test plays out a rotation with its own old and new master keys against an emptied key
 * table. The transaction rolls back afterwards, so other tests' keys are untouched.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional
@ExtendWith(OutputCaptureExtension.class)
class MasterKeyRotationIntegrationTest {

    private static final String USER = "user_rotation";

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UserEncryptionKeyRepository repository;

    @Autowired
    private EncryptionService encryptionService;

    @Autowired
    private EntityManager entityManager;

    private String oldKey;
    private String newKey;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM user_encryption_keys");
        oldKey = newMasterKey();
        newKey = newMasterKey();
    }

    @Test
    void afterRotation_existingDataOpensWithOnlyTheNewKey(CapturedOutput output) {
        SecretKey dataKey = serverWith(oldKey, "").getDataKey(USER);
        repository.flush();
        String stored = encryptionService.encrypt("Book therapy appointment", dataKey);

        rotate(newKey, oldKey);

        SecretKey after = serverWith(newKey, "").getDataKey(USER);
        assertThat(encryptionService.decrypt(stored, after)).isEqualTo("Book therapy appointment");
        SecretKey old = new MasterKeyProvider(oldKey, "").getMasterKey();
        assertThatThrownBy(() -> encryptionService.decryptToBytes(wrappedKey(), old))
                .isInstanceOf(EncryptionException.class);
        assertThat(output).contains("rotation complete: rewrapped=1, already current=0");
    }

    @Test
    void beforeRotationRuns_keysUnderThePreviousMasterKeyAreStillReadable() {
        SecretKey dataKey = serverWith(oldKey, "").getDataKey(USER);

        assertThat(serverWith(newKey, oldKey).getDataKey(USER).getEncoded()).isEqualTo(dataKey.getEncoded());
    }

    @Test
    void rotatingTwice_leavesKeysAlone() {
        serverWith(oldKey, "").getDataKey(USER);
        repository.flush();
        rotate(newKey, oldKey);
        String wrappedOnce = wrappedKey();

        rotate(newKey, oldKey);

        assertThat(wrappedKey()).isEqualTo(wrappedOnce);
    }

    @Test
    void withTheWrongPreviousKey_nothingChangesAndItSaysIncomplete(CapturedOutput output) {
        serverWith(oldKey, "").getDataKey(USER);
        repository.flush();
        String before = wrappedKey();

        rotate(newKey, newMasterKey());

        assertThat(wrappedKey()).isEqualTo(before);
        assertThat(output).contains("rotation INCOMPLETE").doesNotContain("rotation complete");
    }

    @Test
    void withNoPreviousKey_nothingRuns(CapturedOutput output) {
        serverWith(oldKey, "").getDataKey(USER);
        repository.flush();
        String before = wrappedKey();

        rotate(oldKey, "");

        assertThat(wrappedKey()).isEqualTo(before);
        assertThat(output).doesNotContain("Master key rotation");
    }

    /** A freshly started server: its own key cache, configured with these master keys. */
    private UserDataKeyService serverWith(String current, String previous) {
        return new UserDataKeyService(repository, encryptionService,
                new MasterKeyProvider(current, previous), new UserDataKeyCache(), thisTestsTransaction());
    }

    /**
     * New keys are normally saved in a transaction of their own. Here that would wait forever for
     * this test's, which has deleted every key, and it would leave the new key behind afterwards.
     */
    private PlatformTransactionManager thisTestsTransaction() {
        return new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return transactionManager.getTransaction(TransactionDefinition.withDefaults());
            }

            @Override
            public void commit(TransactionStatus status) {
                transactionManager.commit(status);
            }

            @Override
            public void rollback(TransactionStatus status) {
                transactionManager.rollback(status);
            }
        };
    }

    private void rotate(String current, String previous) {
        new MasterKeyRotationRunner(jdbcTemplate, encryptionService, new MasterKeyProvider(current, previous))
                .run(new DefaultApplicationArguments());
        // The runner writes through JDBC, so drop Hibernate's copy of the rows.
        entityManager.clear();
    }

    private String wrappedKey() {
        return jdbcTemplate.queryForObject(
                "SELECT wrapped_dek FROM user_encryption_keys WHERE user_id = ?", String.class, USER);
    }

    private String newMasterKey() {
        return Base64.getEncoder().encodeToString(encryptionService.generateKey().getEncoded());
    }
}
