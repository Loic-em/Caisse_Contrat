package com.example.backend.journal;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApplicationAuditEventRepository extends JpaRepository<ApplicationAuditEvent, UUID> {

    List<ApplicationAuditEvent> findAllByOrderByOccurredAtDesc();
}
