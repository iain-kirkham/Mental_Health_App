package dev.iainkirkham.mental_planner_backend.account;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST controller for the authenticated user's account as a whole. */
@RestController
@RequestMapping("api/account")
public class AccountController {

    private final AccountService service;

    public AccountController(AccountService service) {
        this.service = service;
    }

    /**
     * Permanently deletes everything stored for the user. The frontend's server then deletes their
     * Clerk account.
     *
     * @return status 204 (No Content)
     */
    @DeleteMapping
    public ResponseEntity<Void> deleteData() {
        service.deleteData();
        return ResponseEntity.noContent().build();
    }
}
