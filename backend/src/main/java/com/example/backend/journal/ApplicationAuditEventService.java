package com.example.backend.journal;

import com.example.backend.accounts.AccountNotFoundException;
import com.example.backend.accounts.UserAccount;
import com.example.backend.accounts.UserAccountRepository;
import java.time.Clock;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ApplicationAuditEventService {

    private static final Set<String> PAGE_IDS = Set.of(
            "overview", "validations", "demandes", "bons_caisse", "justificatifs",
            "dashboard", "journal", "journal_comptes", "contracts", "Alertes",
            "Conges-anciennete", "team", "delegations", "parametre", "notifications", "signature");

    private final ApplicationAuditEventRepository events;
    private final UserAccountRepository accounts;
    private final Clock clock;

    public ApplicationAuditEventService(
            ApplicationAuditEventRepository events,
            UserAccountRepository accounts) {
        this.events = events;
        this.accounts = accounts;
        this.clock = Clock.systemUTC();
    }

    @Transactional
    public void recordNavigation(String actorEmail, String pageId) {
        if (!PAGE_IDS.contains(pageId)) {
            throw new IllegalArgumentException("La page consultée n’est pas reconnue.");
        }
        record(actorEmail, "NAVIGATION", "PAGE_VIEWED", pageId, "Consultation d’une page de l’application.");
    }

    @Transactional
    public void recordAccountAction(String actorEmail, String action, UUID accountId, String details) {
        record(actorEmail, "COMPTES", action, "Compte " + accountId, details);
    }

    private void record(String actorEmail, String type, String action, String reference, String details) {
        UserAccount actor = accounts.findByEmailIgnoreCase(actorEmail)
                .orElseThrow(() -> new AccountNotFoundException("Le compte connecté n’existe plus."));
        events.save(new ApplicationAuditEvent(
                UUID.randomUUID(),
                actor,
                type,
                action,
                reference,
                details,
                clock.instant()));
    }
}
