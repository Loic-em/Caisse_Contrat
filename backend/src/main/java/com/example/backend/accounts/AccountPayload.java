package com.example.backend.accounts;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record AccountPayload(
        String employeeId,
        @NotBlank(message = "Le prénom est obligatoire.") String firstName,
        @NotBlank(message = "Le nom est obligatoire.") String lastName,
        @NotBlank(message = "L’adresse e-mail est obligatoire.")
        @Email(message = "L’adresse e-mail n’est pas valide.")
        @Pattern(regexp = "(?i)^[^\\s@]+@diginfactory\\.com$", message = "L’adresse e-mail doit se terminer par @diginfactory.com.")
        String email,
        @NotBlank(message = "Le service est obligatoire.") String department,
        @NotBlank(message = "Le poste est obligatoire.") String jobTitle,
        AccountRole role,
        UUID managerN1Id,
        UUID managerN2Id,
        @Size(min = 12, max = 128, message = "Le mot de passe doit contenir entre 12 et 128 caractères.")
        String password,
        @Size(max = 4_200_000, message = "La photo ne peut pas dépasser 3 Mo.")
        String photoDataUrl) {

    public AccountRequest toAccountRequest() {
        return toAccountRequest(employeeId);
    }

    public AccountRequest toAccountRequest(String generatedEmployeeId) {
        return new AccountRequest(
                generatedEmployeeId,
                firstName,
                lastName,
                email,
                department,
                jobTitle,
                role,
                managerN1Id,
                managerN2Id);
    }
}
