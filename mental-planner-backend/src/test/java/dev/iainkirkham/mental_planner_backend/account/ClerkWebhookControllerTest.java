package dev.iainkirkham.mental_planner_backend.account;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ClerkWebhookControllerTest {

    private static final String DELETED = "{\"type\":\"user.deleted\",\"data\":{\"id\":\"user_1\",\"deleted\":true}}";

    private final WebhookSignature signature = mock(WebhookSignature.class);
    private final AccountService accounts = mock(AccountService.class);
    private final MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new ClerkWebhookController(signature, accounts)).build();

    @BeforeEach
    void signedByClerk() {
        when(signature.isValid(any(), any(), any(), any(), any())).thenReturn(true);
    }

    private void send(String body, int expectedStatus) throws Exception {
        mockMvc.perform(post("/webhooks/clerk").content(body.getBytes(StandardCharsets.UTF_8)))
                .andExpect(status().is(expectedStatus));
    }

    @Test
    void deletesTheDataOfADeletedAccount() throws Exception {
        send(DELETED, 204);
        verify(accounts).deleteData("user_1");
    }

    @Test
    void deletesNothingWithoutAValidSignature() throws Exception {
        when(signature.isValid(any(), any(), any(), any(), any())).thenReturn(false);
        send(DELETED, 400);
        verifyNoInteractions(accounts);
    }

    @Test
    void ignoresOtherEvents() throws Exception {
        send(DELETED.replace("user.deleted", "user.updated"), 204);
        verifyNoInteractions(accounts);
    }

    @Test
    void refusesADeletionThatDoesNotSayWhose() throws Exception {
        send("{\"type\":\"user.deleted\",\"data\":{\"deleted\":true}}", 400);
        send("{\"type\":\"user.deleted\",\"data\":{\"id\":null}}", 400);
        verifyNoInteractions(accounts);
    }

    @Test
    void refusesAnOversizedMessageBeforeCheckingIt() throws Exception {
        send(" ".repeat(64 * 1024 + 1), 413);
        verifyNoInteractions(signature, accounts);
    }
}
