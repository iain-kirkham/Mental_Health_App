package dev.iainkirkham.mental_planner_backend.account;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.time.Instant;

/**
 * Hears from Clerk when an account is deleted, and deletes that person's data. The app's own Delete
 * account button has already done so by then. This covers accounts deleted any other way, such as
 * from Clerk's dashboard.
 * <p>
 * It is outside /api because Clerk has no user token: the signature is what proves who is calling.
 * Clerk tries again later after any reply that isn't a 2xx.
 */
@RestController
public class ClerkWebhookController {

    private static final Logger log = LoggerFactory.getLogger(ClerkWebhookController.class);
    /** Anyone can call this, so don't read more than a real message could need. */
    private static final int MAX_BYTES = 64 * 1024;

    private final WebhookSignature signature;
    private final AccountService accounts;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public ClerkWebhookController(WebhookSignature signature, AccountService accounts) {
        this.signature = signature;
        this.accounts = accounts;
    }

    @PostMapping("/webhooks/clerk")
    public ResponseEntity<Void> receive(@RequestHeader(name = "svix-id", required = false) String id,
                                        @RequestHeader(name = "svix-timestamp", required = false) String timestamp,
                                        @RequestHeader(name = "svix-signature", required = false) String signatures,
                                        HttpServletRequest request) throws IOException {
        byte[] body = request.getInputStream().readNBytes(MAX_BYTES + 1);
        if (body.length > MAX_BYTES) {
            return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE).build();
        }
        if (!signature.isValid(id, timestamp, signatures, body, Instant.now())) {
            return ResponseEntity.badRequest().build();
        }

        JsonNode event = objectMapper.readTree(body);
        if ("user.deleted".equals(event.path("type").asText())) {
            String userId = event.path("data").path("id").textValue(); // null unless it is a string
            if (userId == null || userId.isBlank()) {
                log.error("Clerk said an account was deleted, but not which one");
                return ResponseEntity.badRequest().build();
            }
            accounts.deleteData(userId);
            log.info("Deleted any data left for an account that was deleted in Clerk");
        }
        return ResponseEntity.noContent().build();
    }
}
