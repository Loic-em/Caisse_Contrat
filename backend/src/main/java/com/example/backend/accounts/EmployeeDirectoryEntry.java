package com.example.backend.accounts;

import com.example.backend.contracts.ContractType;
import java.time.Instant;
import java.util.UUID;

public record EmployeeDirectoryEntry(
        UUID id,
        String employeeId,
        String firstName,
        String lastName,
        String email,
        String department,
        String jobTitle,
        AccountRole role,
        AccountStatus status,
        Instant createdAt,
        ContractType contractType,
        boolean hasPhoto) {
}
