package com.example.backend.notification;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    // Le destinataire est toujours déduit de la session : le client ne choisit jamais l'adresse consultée.
    @GetMapping
    public List<Notification> list(Authentication authentication) {
        return service.list(requireEmail(authentication));
    }

    @GetMapping("/unread-count")
    public long unreadCount(Authentication authentication) {
        return service.unreadCount(requireEmail(authentication));
    }

    @PostMapping("/{id}/read")
    public void markRead(@PathVariable UUID id, Authentication authentication) {
        service.markRead(id, requireEmail(authentication));
    }

    @PostMapping("/read-all")
    public void markAllRead(Authentication authentication) {
        service.markAllRead(requireEmail(authentication));
    }

    private String requireEmail(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Connectez-vous pour continuer.");
        }
        return authentication.getName();
    }
}
