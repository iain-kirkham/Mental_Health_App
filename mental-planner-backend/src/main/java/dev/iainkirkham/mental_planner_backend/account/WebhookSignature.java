package dev.iainkirkham.mental_planner_backend.account;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;

/**
 * Checks that a webhook really came from Clerk, which sends them through Svix. See
 * <a href="https://docs.svix.com/receiving/verifying-payloads/how-manual">how Svix signs them</a>.
 * Without a signing secret, nothing is accepted.
 */
@Component
public class WebhookSignature {

    private static final Logger log = LoggerFactory.getLogger(WebhookSignature.class);
    private static final String SECRET_PREFIX = "whsec_";
    private static final String VERSION_PREFIX = "v1,";
    /** An older message could be a recording of a real one, sent again by someone else. */
    private static final Duration TOLERANCE = Duration.ofMinutes(5);

    private final byte[] key;

    public WebhookSignature(@Value("${clerk.webhook.signing-secret:}") String secret) {
        this.key = readKey(secret.strip());
    }

    /** A bad secret shouldn't stop the whole app from starting, so it only turns webhooks off. */
    private static byte[] readKey(String secret) {
        if (secret.isEmpty()) {
            return null;
        }
        try {
            byte[] key = Base64.getDecoder().decode(secret.startsWith(SECRET_PREFIX) ? secret.substring(SECRET_PREFIX.length()) : "");
            if (key.length > 0) {
                return key;
            }
        } catch (IllegalArgumentException e) {
            // Reported below, without the secret.
        }
        log.error("CLERK_WEBHOOK_SIGNING_SECRET isn't a valid signing secret, so Clerk's webhooks will be refused");
        return null;
    }

    public boolean isValid(String id, String timestamp, String signatures, byte[] body, Instant now) {
        if (key == null || id == null || timestamp == null || signatures == null || !isRecent(timestamp, now)) {
            return false;
        }
        byte[] expected = sign(id, timestamp, body);
        // There can be several, for example while the secret is being replaced.
        return Arrays.stream(signatures.split(" "))
                .filter(signature -> signature.startsWith(VERSION_PREFIX))
                .map(signature -> signature.substring(VERSION_PREFIX.length()).getBytes(StandardCharsets.UTF_8))
                .anyMatch(signature -> MessageDigest.isEqual(signature, expected));
    }

    private static boolean isRecent(String timestamp, Instant now) {
        try {
            long secondsApart = Math.abs(Math.subtractExact(now.getEpochSecond(), Long.parseLong(timestamp)));
            return secondsApart <= TOLERANCE.toSeconds();
        } catch (NumberFormatException | ArithmeticException e) {
            return false;
        }
    }

    private byte[] sign(String id, String timestamp, byte[] body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            mac.update((id + "." + timestamp + ".").getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encode(mac.doFinal(body));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Couldn't check a webhook's signature", e);
        }
    }
}
