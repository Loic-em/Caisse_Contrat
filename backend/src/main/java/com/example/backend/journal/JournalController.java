package com.example.backend.journal;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/journal")
public class JournalController {

    private final JournalService service;
    private final ApplicationAuditEventService auditEvents;

    public JournalController(JournalService service, ApplicationAuditEventService auditEvents) {
        this.service = service;
        this.auditEvents = auditEvents;
    }

    @GetMapping
    public List<JournalEntryResponse> list(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Connectez-vous pour continuer.");
        }
        return service.list(authentication.getName());
    }

    @PostMapping("/navigation")
    public void recordNavigation(
            @RequestBody NavigationRequest request,
            Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Connectez-vous pour continuer.");
        }
        if (request == null || request.pageId() == null) {
            throw new IllegalArgumentException("La page consultée est obligatoire.");
        }
        auditEvents.recordNavigation(authentication.getName(), request.pageId());
    }

    public record NavigationRequest(String pageId) {
    }
}
