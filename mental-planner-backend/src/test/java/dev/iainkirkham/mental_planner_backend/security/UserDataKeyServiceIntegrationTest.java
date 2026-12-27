package dev.iainkirkham.mental_planner_backend.security;

import dev.iainkirkham.mental_planner_backend.config.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import javax.crypto.SecretKey;
import java.util.Base64;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class UserDataKeyServiceIntegrationTest {

    @Autowired
    private UserDataKeyService userDataKeyService;

    @Autowired
    private UserEncryptionKeyRepository userEncryptionKeyRepository;

    @Autowired
    private EncryptionService encryptionService;

    @Autowired
    private MasterKeyProvider masterKeyProvider;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Test
    void newKey_isKeptWhenTheChangeThatNeededItIsRolledBack() {
        String userId = "user_rolled_back_" + System.nanoTime();

        SecretKey handedOut = new TransactionTemplate(transactionManager).execute(change -> {
            change.setRollbackOnly();
            return userDataKeyService.getDataKey(userId);
        });

        // It may be cached and used again, so losing it would make that data unreadable for good.
        String wrappedDek = userEncryptionKeyRepository.findById(userId).orElseThrow().getWrappedDek();
        assertThat(encryptionService.decryptToBytes(wrappedDek, masterKeyProvider.getMasterKey()))
                .isEqualTo(handedOut.getEncoded());
    }

    @Test
    void newKey_isTheSameForRequestsThatNeedItAtOnce() {
        for (int i = 0; i < 10; i++) {
            String userId = "user_race_" + System.nanoTime();

            List<String> handedOut = IntStream.range(0, 8).parallel()
                    .mapToObj(request -> Base64.getEncoder().encodeToString(userDataKeyService.getDataKey(userId).getEncoded()))
                    .distinct()
                    .toList();

            String wrappedDek = userEncryptionKeyRepository.findById(userId).orElseThrow().getWrappedDek();
            assertThat(handedOut).containsExactly(Base64.getEncoder().encodeToString(
                    encryptionService.decryptToBytes(wrappedDek, masterKeyProvider.getMasterKey())));
        }
    }

    @Test
    void getDataKey_forNewUser_generatesAndPersistsAWrappedKey() {
        String userId = "user_new_" + System.nanoTime();

        SecretKey dataKey = userDataKeyService.getDataKey(userId);

        assertThat(dataKey.getEncoded()).hasSize(32);
        assertThat(userEncryptionKeyRepository.findById(userId)).isPresent();
    }

    @Test
    void getDataKey_calledTwice_returnsTheSameKey() {
        String userId = "user_repeat_" + System.nanoTime();

        SecretKey first = userDataKeyService.getDataKey(userId);
        SecretKey second = userDataKeyService.getDataKey(userId);

        assertThat(second.getEncoded()).isEqualTo(first.getEncoded());
    }

    @Test
    void getDataKey_forDifferentUsers_returnsDifferentKeys() {
        SecretKey userAKey = userDataKeyService.getDataKey("user_a_" + System.nanoTime());
        SecretKey userBKey = userDataKeyService.getDataKey("user_b_" + System.nanoTime());

        assertThat(userAKey.getEncoded()).isNotEqualTo(userBKey.getEncoded());
    }

    @Test
    void persistedKey_isWrappedNotStoredInTheClear() {
        String userId = "user_wrapped_" + System.nanoTime();

        SecretKey dataKey = userDataKeyService.getDataKey(userId);
        String wrappedDek = userEncryptionKeyRepository.findById(userId).orElseThrow().getWrappedDek();

        // The stored ciphertext must not just be the raw key re-encoded.
        assertThat(wrappedDek).isNotEqualTo(Base64.getEncoder().encodeToString(dataKey.getEncoded()));

        // But unwrapping it with the master key recovers exactly the key that was handed back.
        byte[] unwrapped = encryptionService.decryptToBytes(wrappedDek, masterKeyProvider.getMasterKey());
        assertThat(unwrapped).isEqualTo(dataKey.getEncoded());
    }
}
