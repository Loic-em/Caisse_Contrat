package com.example.backend.journal;

import com.example.backend.accounts.AccountRole;
import com.example.backend.accounts.UserAccount;
import com.example.backend.accounts.UserAccountRepository;
import com.example.backend.cash.CashRequestEvent;
import com.example.backend.cash.CashRequestEventRepository;
import com.example.backend.contracts.ContractEvent;
import com.example.backend.contracts.ContractEventRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class JournalService {

    private final CashRequestEventRepository cashEvents;
    private final ContractEventRepository contractEvents;
    private final ApplicationAuditEventRepository applicationEvents;
    private final UserAccountRepository accounts;

    public JournalService(
            CashRequestEventRepository cashEvents,
            ContractEventRepository contractEvents,
            ApplicationAuditEventRepository applicationEvents,
            UserAccountRepository accounts) {
        this.cashEvents = cashEvents;
        this.contractEvents = contractEvents;
        this.applicationEvents = applicationEvents;
        this.accounts = accounts;
    }

    @Transactional(readOnly = true)
    public List<JournalEntryResponse> list(String actorEmail) {
        UserAccount actor = accounts.findByEmailIgnoreCase(actorEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Connectez-vous pour continuer."));
        if (actor.getRole() != AccountRole.ADMINISTRATEUR) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Le journal des actions est réservé à l’administrateur.");
        }

        Map<UUID, String> names = accounts.findAll().stream()
                .collect(Collectors.toMap(UserAccount::getId, account -> account.getFirstName() + " " + account.getLastName(), (a, b) -> a));

        List<JournalEntryResponse> entries = new ArrayList<>();
        for (CashRequestEvent event : cashEvents.findAllByOrderByOccurredAtDesc()) {
            entries.add(new JournalEntryResponse(
                    event.getOccurredAt(),
                    "CAISSE",
                    event.getAction(),
                    event.getActorId() == null ? "Système" : names.getOrDefault(event.getActorId(), "Utilisateur inconnu"),
                    "Demande " + event.getRequestId(),
                    describeCash(event)));
        }
        for (ContractEvent event : contractEvents.findAllByOrderByOccurredAtDesc()) {
            entries.add(new JournalEntryResponse(
                    event.getOccurredAt(),
                    "CONTRATS",
                    event.getAction(),
                    names.getOrDefault(event.getActorId(), "Utilisateur inconnu"),
                    event.getContractId() == null ? "Contrats" : "Contrat " + event.getContractId(),
                    event.getAction()));
        }
        for (ApplicationAuditEvent event : applicationEvents.findAllByOrderByOccurredAtDesc()) {
            entries.add(new JournalEntryResponse(
                    event.getOccurredAt(),
                    event.getEventType(),
                    event.getAction(),
                    names.getOrDefault(event.getActorId(), "Utilisateur inconnu"),
                    event.getReference() == null ? "" : event.getReference(),
                    event.getDetails() == null ? "" : event.getDetails()));
        }
        entries.sort(Comparator.comparing(JournalEntryResponse::occurredAt).reversed());
        if (entries.size() > 300) {
            return entries.subList(0, 300);
        }
        return entries;
    }

    private String describeCash(com.example.backend.cash.CashRequestEvent event) {
        if (event.getReason() != null && !event.getReason().isBlank()) {
            return event.getPreviousStatus() + " → " + event.getNewStatus() + " : " + event.getReason();
        }
        return event.getPreviousStatus() + " → " + event.getNewStatus();
    }
}
