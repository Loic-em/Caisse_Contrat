package com.example.backend.journal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import com.example.backend.accounts.UserAccount;

@Entity
@Table(name = "application_audit_events")
public class ApplicationAuditEvent {

    @Id
    private UUID id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "actor_id", nullable = false)
    private UserAccount actor;

    @Column(name = "event_type", nullable = false, length = 32)
    private String eventType;

    @Column(nullable = false, length = 48)
    private String action;

    @Column(length = 160)
    private String reference;

    @Column(length = 500)
    private String details;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected ApplicationAuditEvent() {
    }

    public ApplicationAuditEvent(
            UUID id,
            UserAccount actor,
            String eventType,
            String action,
            String reference,
            String details,
            Instant occurredAt) {
        this.id = id;
        this.actor = actor;
        this.eventType = eventType;
        this.action = action;
        this.reference = reference;
        this.details = details;
        this.occurredAt = occurredAt;
    }

    public UUID getActorId() {
        return actor.getId();
    }

    public String getEventType() {
        return eventType;
    }

    public String getAction() {
        return action;
    }

    public String getReference() {
        return reference;
    }

    public String getDetails() {
        return details;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
