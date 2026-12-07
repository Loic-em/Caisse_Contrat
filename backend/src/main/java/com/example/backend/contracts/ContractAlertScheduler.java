package com.example.backend.contracts;

import com.example.backend.accounts.AccountRole;
import com.example.backend.accounts.AccountStatus;
import com.example.backend.accounts.UserAccount;
import com.example.backend.accounts.UserAccountRepository;
import com.example.backend.notification.NotificationService;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ContractAlertScheduler {

    private static final ZoneId ZONE = ZoneId.of("Africa/Abidjan");

    private final EmploymentContractRepository contracts;
    private final UserAccountRepository accounts;
    private final NotificationService notifications;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public ContractAlertScheduler(
            EmploymentContractRepository contracts,
            UserAccountRepository accounts,
            @org.springframework.beans.factory.annotation.Autowired(required = false)
            NotificationService notifications) {
        this(contracts, accounts, notifications, Clock.system(ZONE));
    }

    ContractAlertScheduler(
            EmploymentContractRepository contracts,
            UserAccountRepository accounts,
            NotificationService notifications,
            Clock clock) {
        this.contracts = contracts;
        this.accounts = accounts;
        this.notifications = notifications;
        this.clock = clock;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void checkAtStartup() {
        sendAlerts();
    }

    @Scheduled(cron = "0 0 8 */2 * *", zone = "Africa/Abidjan")
    public void checkEveryTwoDays() {
        sendAlerts();
    }

    public int sendAlerts() {
        if (notifications == null) {
            return 0;
        }
        LocalDate today = LocalDate.now(clock);
        LocalDate limit = today.plusDays(30);
        int sent = 0;
        List<UserAccount> recipients = accounts.findAll().stream()
                .filter(account -> account.getStatus() == AccountStatus.ACTIVE)
                .filter(account -> account.getRole() == AccountRole.COMPTABLE
                        || account.getRole() == AccountRole.DIRECTEUR_GENERAL
                        || account.getRole() == AccountRole.ADJOINT_COMPTABLE)
                .toList();

        for (EmploymentContract contract : contracts.findAll()) {
            if (contract.getEndDate() == null) {
                continue;
            }
            if (contract.getType() != ContractType.CDD && contract.getType() != ContractType.STAGE) {
                continue;
            }
            if (contract.getStatus() != ContractStatus.ACTIF && contract.getStatus() != ContractStatus.A_RENOUVELER) {
                continue;
            }
            if (contract.getEndDate().isBefore(today) || contract.getEndDate().isAfter(limit)) {
                continue;
            }
            long bucket = today.toEpochDay() / 2;
            String employeeName = contract.getEmployee().getFirstName() + " " + contract.getEmployee().getLastName();
            for (UserAccount recipient : recipients) {
                if (recipient.getId().equals(contract.getEmployee().getId())) {
                    continue;
                }
                // Le responsable direct est également destinataire.
                boolean isSupervisor = contract.getSupervisor() != null
                        && contract.getSupervisor().getId().equals(recipient.getId());
                String dedupKey = "contract-end:" + contract.getId() + ":" + recipient.getEmail() + ":" + bucket;
                try {
                    notifications.createOnce(
                            dedupKey,
                            recipient.getEmail(),
                            "Fin de contrat à venir",
                            "Le contrat " + contract.getType() + " de " + employeeName
                                    + " arrive à échéance le " + contract.getEndDate()
                                    + ". Une décision (renouvellement, passage en CDI ou fin) est attendue.",
                            null);
                    sent++;
                } catch (IllegalArgumentException ignored) {
                    // destinataire ou clé invalide : on continue
                }
            }
            // Assure la notification au responsable direct s'il n'est pas déjà dans la liste.
            if (contract.getSupervisor() != null && contract.getSupervisor().getStatus() == AccountStatus.ACTIVE) {
                UserAccount supervisor = contract.getSupervisor();
                boolean alreadyIncluded = recipients.stream().anyMatch(r -> r.getId().equals(supervisor.getId()));
                if (!alreadyIncluded) {
                    String dedupKey = "contract-end:" + contract.getId() + ":" + supervisor.getEmail() + ":" + bucket;
                    try {
                        notifications.createOnce(
                                dedupKey,
                                supervisor.getEmail(),
                                "Fin de contrat à venir",
                                "Le contrat " + contract.getType() + " de " + employeeName
                                        + " arrive à échéance le " + contract.getEndDate()
                                        + ". Une décision (renouvellement, passage en CDI ou fin) est attendue.",
                                null);
                        sent++;
                    } catch (IllegalArgumentException ignored) {
                    }
                }
            }
        }
        return sent;
    }
}
