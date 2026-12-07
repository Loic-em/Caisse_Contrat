package com.example.backend.journal;

import java.time.Instant;
import java.util.UUID;

public record JournalEntryResponse(
        Instant occurredAt,
        String type,
        String action,
        String actor,
        String reference,
        String details) {
}
