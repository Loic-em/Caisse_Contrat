package com.example.backend.accounts;

import java.text.Normalizer;
import java.util.Locale;
import org.springframework.stereotype.Component;

@Component
public class EmployeeIdentifierGenerator {

    private final UserAccountRepository accounts;

    public EmployeeIdentifierGenerator(UserAccountRepository accounts) {
        this.accounts = accounts;
    }

    public String next(String department) {
        String code = departmentCode(department);
        long sequence = accounts.nextEmployeeIdSequence();
        if (sequence > 999) {
            throw new IllegalStateException(
                    "La séquence des matricules DIGIN a atteint 999. Faites évoluer le format avant toute nouvelle création.");
        }
        return "DIGIN%03d%s".formatted(sequence, code);
    }

    private String departmentCode(String department) {
        if (department == null || department.isBlank()) {
            throw new IllegalArgumentException("Le département est obligatoire pour générer le matricule.");
        }
        String normalized = Normalizer.normalize(department.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replaceAll("[^A-Za-z]", "")
                .toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "DEV", "DEVELOPPEMENT" -> "D";
            case "RH", "RESSOURCESHUMAINES" -> "R";
            case "CHEFDEPROJET", "PROJET" -> "P";
            case "COMPTABILITE" -> "C";
            default -> normalized.isEmpty()
                    ? throwInvalidDepartment(department)
                    : normalized.substring(0, 1);
        };
    }

    private String throwInvalidDepartment(String department) {
        throw new IllegalArgumentException(
                "Aucun code de matricule ne peut être généré pour le département « " + department + " ».");
    }
}
