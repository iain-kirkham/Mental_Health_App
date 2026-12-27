package dev.iainkirkham.mental_planner_backend.account;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

/** Uses the example from Svix's own documentation. */
class WebhookSignatureTest {

    private static final String SECRET = "whsec_plJ3nmyCDGBKInavdOK15jsl";
    private static final String ID = "msg_loFOjxBNrRLzqYUf";
    private static final String TIMESTAMP = "1731705121";
    private static final String SIGNATURE = "v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=";
    private static final byte[] BODY = "{\"event_type\":\"ping\",\"data\":{\"success\":true}}".getBytes(StandardCharsets.UTF_8);
    private static final Instant SENT = Instant.ofEpochSecond(1731705121);

    private final WebhookSignature signature = new WebhookSignature(SECRET);

    @Test
    void acceptsAGenuineMessage() {
        assertThat(signature.isValid(ID, TIMESTAMP, SIGNATURE, BODY, SENT)).isTrue();
        assertThat(signature.isValid(ID, TIMESTAMP, "v1,b2xk " + SIGNATURE, BODY, SENT)).as("one of several").isTrue();
        assertThat(new WebhookSignature(SECRET + "\n").isValid(ID, TIMESTAMP, SIGNATURE, BODY, SENT)).as("pasted with a line break").isTrue();
    }

    @Test
    void refusesAnythingChanged() {
        byte[] otherBody = "{\"event_type\":\"ping\",\"data\":{\"success\":false}}".getBytes(StandardCharsets.UTF_8);
        assertThat(signature.isValid(ID, TIMESTAMP, SIGNATURE, otherBody, SENT)).as("body").isFalse();
        assertThat(signature.isValid("msg_other", TIMESTAMP, SIGNATURE, BODY, SENT)).as("id").isFalse();
        assertThat(signature.isValid(ID, "1731705122", SIGNATURE, BODY, SENT)).as("timestamp").isFalse();
        assertThat(signature.isValid(ID, TIMESTAMP, SIGNATURE.replace("v1,", "v2,"), BODY, SENT)).as("version").isFalse();
        assertThat(signature.isValid(ID, TIMESTAMP, "", BODY, SENT)).as("empty signature").isFalse();
    }

    @Test
    void refusesAMessageWithMissingHeaders() {
        assertThat(signature.isValid(null, TIMESTAMP, SIGNATURE, BODY, SENT)).isFalse();
        assertThat(signature.isValid(ID, null, SIGNATURE, BODY, SENT)).isFalse();
        assertThat(signature.isValid(ID, TIMESTAMP, null, BODY, SENT)).isFalse();
        assertThat(signature.isValid(ID, "yesterday", SIGNATURE, BODY, SENT)).isFalse();
        assertThat(signature.isValid(ID, String.valueOf(Long.MIN_VALUE), SIGNATURE, BODY, SENT)).isFalse();
    }

    @Test
    void refusesAMessageFromTheWrongTime() {
        assertThat(signature.isValid(ID, TIMESTAMP, SIGNATURE, BODY, SENT.plusSeconds(300))).isTrue();
        assertThat(signature.isValid(ID, TIMESTAMP, SIGNATURE, BODY, SENT.plusSeconds(301))).isFalse();
        assertThat(signature.isValid(ID, TIMESTAMP, SIGNATURE, BODY, SENT.minusSeconds(301))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "whsec_", "whsec_not base64!", "plJ3nmyCDGBKInavdOK15jsl"})
    void refusesEverythingWithoutAUsableSecret(String secret) {
        assertThat(new WebhookSignature(secret).isValid(ID, TIMESTAMP, SIGNATURE, BODY, SENT)).isFalse();
    }
}
