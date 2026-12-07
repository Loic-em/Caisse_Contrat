package com.example.backend.notification;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {
    List<Notification> findByRecipientEmailOrderByCreatedAtDesc(String recipientEmail);
    List<Notification> findByRecipientEmailAndReadFlagFalse(String recipientEmail);
    long countByRecipientEmailAndReadFlagFalse(String recipientEmail);
    boolean existsByDedupKey(String dedupKey);
}