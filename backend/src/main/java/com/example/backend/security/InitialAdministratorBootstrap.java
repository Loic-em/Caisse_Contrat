package com.example.backend.security;

import com.example.backend.accounts.AccountRequest;
import com.example.backend.accounts.AccountRole;
import com.example.backend.accounts.AccountService;
import com.example.backend.accounts.UserAccountRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Garantit qu'un compte administrateur utilisable existe au démarrage.
 *
 * <p>Le mot de passe configuré est toujours chiffré (BCrypt) avant d'être stocké : le stocker en clair
 * rend la connexion impossible, car Spring Security compare le mot de passe saisi à un hash BCrypt.
 * Un administrateur existant n'est jamais supprimé.</p>
 */
@Component
public class InitialAdministratorBootstrap implements ApplicationRunner {

    private final AccountService accountService;
    private final UserAccountRepository accounts;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;
    private final boolean forcePasswordReset;

    public InitialAdministratorBootstrap(
            AccountService accountService,
            UserAccountRepository accounts,
            PasswordEncoder passwordEncoder,
            @Value("${APP_BOOTSTRAP_ADMIN_EMAIL:}") String adminEmail,
            @Value("${APP_BOOTSTRAP_ADMIN_PASSWORD:}") String adminPassword,
            @Value("${APP_BOOTSTRAP_ADMIN_RESET_PASSWORD:false}") boolean forcePasswordReset) {
        this.accountService = accountService;
        this.accounts = accounts;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.forcePasswordReset = forcePasswordReset;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (adminEmail.isBlank() && adminPassword.isBlank()) {
            if (accounts.existsByRoleAndActiveTrue(AccountRole.ADMINISTRATEUR)) {
                return;
            }
            throw new IllegalStateException(
                    "Aucun administrateur actif n’existe. Définissez APP_BOOTSTRAP_ADMIN_EMAIL "
                            + "et APP_BOOTSTRAP_ADMIN_PASSWORD dans backend/.env.");
        }
        if (adminEmail.isBlank() || adminPassword.isBlank()) {
            throw new IllegalStateException(
                    "APP_BOOTSTRAP_ADMIN_EMAIL et APP_BOOTSTRAP_ADMIN_PASSWORD doivent être définis ensemble.");
        }
        if (adminPassword.length() < 12) {
            throw new IllegalStateException("APP_BOOTSTRAP_ADMIN_PASSWORD doit contenir au moins 12 caractères.");
        }

        String normalizedEmail = adminEmail.trim().toLowerCase();

        AccountRequest request = new AccountRequest(
                "ADMIN",
                "Admin",
                "Digin",
                normalizedEmail,
                "Direction",
                "Administrateur systeme",
                AccountRole.ADMINISTRATEUR,
                null,
                null);

        accountService.ensureInitialAdministrator(
                request,
                passwordEncoder.encode(adminPassword),
                forcePasswordReset);
    }
}
