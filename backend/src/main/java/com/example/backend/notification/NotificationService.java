package com.example.backend.notification;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Service
public class NotificationService {
    private static final int MAX_MESSAGE_LENGTH = 2000;

    private final NotificationRepository repository;

    public NotificationService(NotificationRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public Notification create(String recipientEmail, String title, String message) {
        return create(recipientEmail, title, message, null);
    }

    /** Crée une notification rattachée à une demande de caisse. */
    @Transactional
    public Notification create(String recipientEmail, String title, String message, String relatedRequestId) {
        return repository.save(build(recipientEmail, title, message, relatedRequestId, null));
    }

    /**
     * Crée la notification seulement si la clé n'a jamais été utilisée.
     * Sert aux rappels automatiques (ex. « rappel-j2:{idDemande}:{idComptable} ») pour qu'un même
     * rappel ne parte qu'une fois, même si la tâche planifiée tourne plusieurs fois.
     */
    @Transactional
    public Optional<Notification> createOnce(String dedupKey, String recipientEmail, String title,
                                             String message, String relatedRequestId) {
        if (dedupKey == null || dedupKey.isBlank()) {
            throw new IllegalArgumentException("La clé d'unicité de la notification est obligatoire.");
        }
        if (repository.existsByDedupKey(dedupKey)) {
            return Optional.empty();
        }
        return Optional.of(repository.save(build(recipientEmail, title, message, relatedRequestId, dedupKey)));
    }

    @Transactional(readOnly = true)
    public List<Notification> list(String recipientEmail) {
        return repository.findByRecipientEmailOrderByCreatedAtDesc(recipientEmail);
    }

    @Transactional(readOnly = true)
    public long unreadCount(String recipientEmail) {
        return repository.countByRecipientEmailAndReadFlagFalse(recipientEmail);
    }

    @Transactional
    public void markRead(UUID id, String recipientEmail) {
        Notification notification = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification introuvable."));
        if (!notification.getRecipientEmail().equalsIgnoreCase(recipientEmail)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cette notification ne vous appartient pas.");
        }
        notification.setReadFlag(true);
    }

    @Transactional
    public void markAllRead(String recipientEmail) {
        repository.findByRecipientEmailAndReadFlagFalse(recipientEmail).forEach(n -> n.setReadFlag(true));
    }

    private Notification build(String recipientEmail, String title, String message,
                               String relatedRequestId, String dedupKey) {
        if (recipientEmail == null || recipientEmail.isBlank()) {
            throw new IllegalArgumentException("Le destinataire de la notification est obligatoire.");
        }
        Notification n = new Notification();
        n.setRecipientEmail(recipientEmail.trim());
        n.setTitle(title);
        n.setMessage(message != null && message.length() > MAX_MESSAGE_LENGTH
            ? message.substring(0, MAX_MESSAGE_LENGTH)
            : message);
        n.setRelatedRequestId(relatedRequestId);
        n.setDedupKey(dedupKey);
        return n;
    }
}