package dev.iainkirkham.mental_planner_backend.security;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import javax.crypto.SecretKey;
import java.util.Arrays;

/**
 * Gets or creates the per-user data encryption key (DEK) used to encrypt that user's
 * field values, transparently handling envelope wrapping/unwrapping under the application
 * master key and short-lived caching so callers never see key material management.
 */
@Service
public class UserDataKeyService {

    private final UserEncryptionKeyRepository repository;
    private final EncryptionService encryptionService;
    private final MasterKeyProvider masterKeyProvider;
    private final UserDataKeyCache keyCache;
    private final TransactionTemplate ownTransaction;

    public UserDataKeyService(UserEncryptionKeyRepository repository,
                               EncryptionService encryptionService,
                               MasterKeyProvider masterKeyProvider,
                               UserDataKeyCache keyCache,
                               PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.encryptionService = encryptionService;
        this.masterKeyProvider = masterKeyProvider;
        this.keyCache = keyCache;
        this.ownTransaction = new TransactionTemplate(transactionManager);
        this.ownTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Returns the given user's data encryption key, generating and persisting one
     * (wrapped under the master key) on first use.
     */
    public SecretKey getDataKey(String userId) {
        SecretKey cached = keyCache.get(userId);
        if (cached != null) {
            return cached;
        }

        SecretKey dataKey = unwrap(findOrCreateWrappedKey(userId));
        keyCache.put(userId, dataKey);
        return dataKey;
    }

    private String findOrCreateWrappedKey(String userId) {
        return repository.findById(userId)
                .map(UserEncryptionKey::getWrappedDek)
                .orElseGet(() -> createWrappedKey(userId));
    }

    /**
     * Saves the key in a transaction of its own. It is cached and used from here on, so it has to
     * outlast the change that first needed it, even if that is rolled back.
     */
    private String createWrappedKey(String userId) {
        SecretKey newDataKey = encryptionService.generateKey();
        String wrapped = encryptionService.encrypt(newDataKey.getEncoded(), masterKeyProvider.getMasterKey());

        return ownTransaction.execute(status -> {
            repository.insertIfAbsent(userId, wrapped);
            // Another request may have created this user's key first - use theirs.
            return repository.findById(userId).orElseThrow().getWrappedDek();
        });
    }

    private SecretKey unwrap(String wrappedDek) {
        byte[] rawKey = decryptWrappedKey(wrappedDek);
        try {
            // toKey()/SecretKeySpec clones rawKey internally, so zeroing our copy afterward
            // doesn't affect the returned key - see EncryptionService.generateKey().
            return encryptionService.toKey(rawKey);
        } finally {
            Arrays.fill(rawKey, (byte) 0);
        }
    }

    /**
     * Falls back to the previous master key, so users aren't locked out during a rotation
     * before {@link MasterKeyRotationRunner} has reached their key.
     */
    private byte[] decryptWrappedKey(String wrappedDek) {
        try {
            return encryptionService.decryptToBytes(wrappedDek, masterKeyProvider.getMasterKey());
        } catch (EncryptionException e) {
            SecretKey previousKey = masterKeyProvider.getPreviousMasterKey().orElseThrow(() -> e);
            return encryptionService.decryptToBytes(wrappedDek, previousKey);
        }
    }
}
