package com.example.backend.cash;

import com.example.backend.accounts.AccountNotFoundException;
import com.example.backend.accounts.AccountRole;
import com.example.backend.accounts.AccountStatus;
import com.example.backend.accounts.UserAccount;
import com.example.backend.accounts.UserAccountRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CashRequestService {

    private final CashRequestRepository requests;
    private final CashRequestEventRepository events;
    private final UserAccountRepository accounts;
    private final Clock clock;
    private final int minimumRejectionReasonLength;
    private com.example.backend.notification.NotificationService notificationService;
    private CashVoucherService cashVoucherService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setNotificationService(com.example.backend.notification.NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setCashVoucherService(CashVoucherService cashVoucherService) {
        this.cashVoucherService = cashVoucherService;
    }

    @Autowired
    public CashRequestService(
            CashRequestRepository requests,
            CashRequestEventRepository events,
            UserAccountRepository accounts,
            @Value("${app.cash.rejection-min-length:10}") int minimumRejectionReasonLength) {
        this(requests, events, accounts, Clock.systemUTC(), minimumRejectionReasonLength);
    }

    CashRequestService(
            CashRequestRepository requests,
            CashRequestEventRepository events,
            UserAccountRepository accounts,
            Clock clock,
            int minimumRejectionReasonLength) {
        this.requests = requests;
        this.events = events;
        this.accounts = accounts;
        this.clock = clock;
        this.minimumRejectionReasonLength = minimumRejectionReasonLength;
    }

    @Transactional
    public int regularizeExpiredRequests() {
        LocalDate today = LocalDate.now(clock);
        Instant now = clock.instant();
        List<CashRequest> expiredRequests = requests.findAllByStatusAndEndDateLessThanEqual(CashRequestStatus.DECAISSEE, today);
        for (CashRequest request : expiredRequests) {
            CashRequestStatus previousStatus = request.getStatus();
            request.markInRegularization(today, now);
            requests.save(request);
            events.save(new CashRequestEvent(
                    UUID.randomUUID(),
                    request.getId(),
                    null,
                    "SYSTEM_REGULARIZATION_STARTED",
                    previousStatus.name(),
                    request.getStatus().name(),
                    null,
                    now));
        }
        return expiredRequests.size();
    }

    @Transactional(readOnly = true)
    public List<CashRequestResponse> findAll(String viewerEmail) {
        UserAccount viewer = findActiveAccount(viewerEmail);
        List<CashRequest> visibleRequests = canSeeAllRequests(viewer)
                ? requests.findAllByOrderByCreatedAtDesc()
                : requests.findVisibleTo(viewer.getId());
        return visibleRequests.stream().map(CashRequestResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public CashRequestResponse findById(UUID id, String viewerEmail) {
        UserAccount viewer = findActiveAccount(viewerEmail);
        CashRequest request = findRequest(id);
        requireVisible(viewer, request);
        return CashRequestResponse.from(request);
    }

    @Transactional
    public CashRequestResponse create(CashRequestPayload payload, String requesterEmail) {
        validateRequest(payload);
        UserAccount requester = findActiveAccount(requesterEmail);
        if (requester.getRole() == AccountRole.ADMINISTRATEUR) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "L'administrateur ne peut pas créer de demande de caisse.");
        }

        Instant now = clock.instant();
        CashRequest request = new CashRequest(
                UUID.randomUUID(),
                payload.subject(),
                payload.location(),
                payload.startDate(),
                payload.endDate(),
                payload.category(),
                payload.attachmentName(),
                payload.missionPurpose(),
                payload.missionReference(),
                payload.contactName(),
                payload.contactPhone(),
                payload.activityArea(),
                payload.activityDetails(),
                payload.clientPartner(),
                requester,
                now,
                now);
        requests.save(request);
        recordEvent(request, requester, "CREATED", null, null);
        if (notificationService != null) {
            notificationService.create(requester.getEmail(), "Nouvelle demande", "Votre demande de caisse a été créée.");
        }
        return CashRequestResponse.from(request);
    }

    @Transactional
    public CashRequestResponse update(UUID id, CashRequestPayload payload, String requesterEmail) {
        validateRequest(payload);
        UserAccount requester = findActiveAccount(requesterEmail);
        CashRequest request = findRequest(id);
        requireRequester(requester, request);
        if (request.getStatus() != CashRequestStatus.DRAFT
                && request.getStatus() != CashRequestStatus.SOUMISE
                && request.getStatus() != CashRequestStatus.A_CORRIGER) {
            throw new IllegalArgumentException("La demande ne peut plus être modifiée à cette étape.");
        }

        CashRequestStatus previousStatus = request.getStatus();
        Instant now = clock.instant();
        request.updateDetails(
                payload.subject(),
                payload.location(),
                payload.startDate(),
                payload.endDate(),
                payload.category(),
                payload.attachmentName(),
                payload.missionPurpose(),
                payload.missionReference(),
                payload.contactName(),
                payload.contactPhone(),
                payload.activityArea(),
                payload.activityDetails(),
                payload.clientPartner(),
                now);
        requests.save(request);
        recordEvent(request, requester, "MODIFIED", previousStatus, null);
        return CashRequestResponse.from(request);
    }

    @Transactional
    public CashRequestResponse submit(UUID id, String requesterEmail) {
        UserAccount requester = findActiveAccount(requesterEmail);
        CashRequest request = findRequest(id);
        requireRequester(requester, request);
        if (request.getStartDate().isBefore(LocalDate.now(clock))) {
            throw new IllegalArgumentException("La date de debut ne peut pas etre dans le passe au moment de la soumission.");
        }
        UserAccount managerN1 = requester.getManagerN1();
        UserAccount managerN2 = requester.getManagerN2();
        UserAccount validatorN1;
        UserAccount validatorN2;

        if (requester.getRole() == AccountRole.COMPTABLE) {
            // Comptable demandeur : seul le DG donne son avis, puis la comptabilité arrête le montant définitif.
            validatorN1 = managerN1;
            validatorN2 = null;
            if (validatorN1 == null || validatorN1.getRole() != AccountRole.DIRECTEUR_GENERAL) {
                throw new IllegalArgumentException("Le Comptable demandeur doit être rattaché au Directeur Général.");
            }
        } else if (accounts.existsByManagerN2_Id(requester.getId())) {
            // Demandeur N+2 : pas de visa N+1, la comptabilité intervient directement.
            if (managerN1 == null || managerN1.getRole() != AccountRole.DIRECTEUR_GENERAL
                    || managerN1.getStatus() != AccountStatus.ACTIVE) {
                throw new IllegalArgumentException("Le Directeur Général du demandeur N+2 doit être actif.");
            }
            validatorN1 = findActiveAccountingOfficer(
                    "Aucun Comptable ni Adjoint comptable actif n'est configuré pour traiter cette demande.");
            validatorN2 = null;
        } else if (accounts.existsByManagerN1_Id(requester.getId())) {
            // Demandeur N+1 : son N+2 valide, puis la comptabilité.
            validatorN1 = managerN1;
            validatorN2 = findActiveAccountingOfficer(
                    "Aucun Comptable ni Adjoint comptable actif n'est configuré pour traiter cette demande.");
            if (validatorN1 == null || validatorN1.getId().equals(requester.getId())) {
                throw new IllegalArgumentException("Le responsable N+2 du demandeur N+1 n'est pas défini.");
            }
        } else {
            // Circuit normal : N+1 puis N+2.
            validatorN1 = managerN1;
            validatorN2 = managerN2;
        }

        if (validatorN1 != null && validatorN1.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Le premier intervenant du circuit est désactivé et doit être remplacé.");
        }
        if (validatorN2 != null && validatorN2.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Le second intervenant du circuit est désactivé et doit être remplacé.");
        }

        CashRequestStatus previousStatus = request.getStatus();
        Instant now = clock.instant();
        request.submit(validatorN1, validatorN2, now);
        requests.save(request);
        recordEvent(request, requester, "SUBMITTED", previousStatus, null);
        if (notificationService != null && request.getValidatorN1() != null) {
            notificationService.create(request.getValidatorN1().getEmail(),
                    "Demande à valider",
                    "La demande de caisse « " + request.getSubject() + " » attend votre validation.",
                    request.getId().toString());
        }
        return CashRequestResponse.from(request);
    }

    @Transactional
    public CashRequestResponse approve(UUID id, String validatorEmail) {
        UserAccount validator = findActiveAccount(validatorEmail);
        CashRequest request = findRequest(id);
        CashRequestStatus previousStatus = request.getStatus();
        Instant now = clock.instant();

        if (previousStatus == CashRequestStatus.SOUMISE) {
            requireValidator(validator, request.getValidatorN1(), request.getValidatorN1() != null
                    && (request.getValidatorN1().getRole() == AccountRole.COMPTABLE
                            || request.getValidatorN1().getRole() == AccountRole.ADJOINT_COMPTABLE)
                    ? "Comptabilité" : "N+1", request);
            request.approveN1(now);
        } else if (previousStatus == CashRequestStatus.VALIDEE_N1) {
            requireValidator(validator, request.getValidatorN2(), request.getValidatorN2() != null
                    && (request.getValidatorN2().getRole() == AccountRole.COMPTABLE
                            || request.getValidatorN2().getRole() == AccountRole.ADJOINT_COMPTABLE)
                    ? "Comptabilité" : "N+2", request);
            request.approveN2(now);
        } else {
            throw new IllegalArgumentException("Cette demande n'attend pas une validation hiérarchique.");
        }

        requests.save(request);
        recordEvent(
                request,
                validator,
                validator.getRole() == AccountRole.COMPTABLE || validator.getRole() == AccountRole.ADJOINT_COMPTABLE
                        ? "ACCOUNTING_APPROVED"
                        : previousStatus == CashRequestStatus.SOUMISE ? "N1_APPROVED" : "N2_APPROVED",
                previousStatus,
                null);

        if (notificationService != null) {
            if (request.getStatus() == CashRequestStatus.VALIDEE_N1 && request.getValidatorN2() != null) {
                notificationService.create(request.getValidatorN2().getEmail(),
                        "Demande à valider",
                        "La demande de caisse « " + request.getSubject() + " » attend votre validation (étape suivante du circuit).",
                        request.getId().toString());
            } else if (request.getStatus() == CashRequestStatus.VALIDEE && request.getRequester() != null) {
                notificationService.create(request.getRequester().getEmail(),
                        "Demande validée",
                        validator.getRole() == AccountRole.COMPTABLE || validator.getRole() == AccountRole.ADJOINT_COMPTABLE
                                ? "La comptabilité a validé l'étape précédente de votre demande « "
                                        + request.getSubject() + " ». Le montant définitif doit maintenant être arrêté."
                                : "Votre demande de caisse « " + request.getSubject()
                                        + " » a été validée et transmise à la comptabilité.",
                        request.getId().toString());
            }
        }
        return CashRequestResponse.from(request);
    }

    @Transactional
    public CashRequestResponse reject(UUID id, String reason, String validatorEmail) {
        UserAccount validator = findActiveAccount(validatorEmail);
        if (reason == null || reason.trim().length() < minimumRejectionReasonLength) {
            throw new IllegalArgumentException(
                    "Le motif du rejet doit contenir au moins " + minimumRejectionReasonLength + " caractères.");
        }
        CashRequest request = findRequest(id);
        CashRequestStatus previousStatus = request.getStatus();
        if (previousStatus == CashRequestStatus.SOUMISE) {
            requireValidator(validator, request.getValidatorN1(), "N+1", request);
        } else if (previousStatus == CashRequestStatus.VALIDEE_N1) {
            requireValidator(validator, request.getValidatorN2(), "N+2", request);
        } else {
            throw new IllegalArgumentException("Cette demande n'attend pas une décision hiérarchique.");
        }

        Instant now = clock.instant();
        request.reject(reason, now);
        requests.save(request);
        recordEvent(request, validator, "REJECTED", previousStatus, reason.trim());
        if (notificationService != null && request.getRequester() != null) {
            notificationService.create(request.getRequester().getEmail(),
                    "Demande rejetée",
                    "Votre demande de caisse « " + request.getSubject() + " » a été rejetée : " + reason.trim(),
                    request.getId().toString());
        }
        return CashRequestResponse.from(request);
    }

    @Transactional
    public CashRequestResponse cancel(UUID id, String reason, String requesterEmail) {
        UserAccount requester = findActiveAccount(requesterEmail);
        CashRequest request = findRequest(id);
        requireRequester(requester, request);
        CashRequestStatus previousStatus = request.getStatus();
        Instant now = clock.instant();
        request.cancel(reason, now);
        requests.save(request);
        recordEvent(request, requester, "CANCELLED", previousStatus, reason.trim());
        return CashRequestResponse.from(request);
    }

    @Transactional
    public CashRequestResponse setFinalAmount(
            UUID id,
            BigDecimal finalAmount,
            String reason,
            String accountantEmail) {
        UserAccount accountant = findActiveAccount(accountantEmail);
        CashRequest request = findRequest(id);
        requireAccountingPermission(accountant, request);
        if (reason != null && reason.length() > 1000) {
            throw new IllegalArgumentException("Le motif ne peut pas dépasser 1 000 caractères.");
        }

        CashRequestStatus previousStatus = request.getStatus();
        Instant now = clock.instant();
        request.setFinalAmount(finalAmount, reason, now);
        requests.save(request);
        recordEvent(
                request,
                accountant,
                "FINAL_AMOUNT_SET",
                previousStatus,
                reason == null || reason.isBlank() ? null : reason.trim());
        if (notificationService != null && request.getRequester() != null) {
            notificationService.create(request.getRequester().getEmail(),
                    "Montant définitif fixé",
                    "Le montant définitif de votre demande de caisse « " + request.getSubject()
                            + " » est fixé à " + finalAmount + " FCFA.",
                    request.getId().toString());
        }
        return CashRequestResponse.from(request);
    }

    private void requireAccountingPermission(UserAccount actor, CashRequest request) {
        if (request.getStatus() != CashRequestStatus.VALIDEE) {
            throw new IllegalArgumentException("Seule une demande validée peut être traitée par la comptabilité.");
        }
        if (request.getRequester() == null || request.getRequester().getId().equals(actor.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas traiter votre propre demande.");
        }
        boolean permitted = actor.getRole() == AccountRole.COMPTABLE
                || actor.getRole() == AccountRole.ADJOINT_COMPTABLE;
        if (!permitted) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cette opération est réservée à la comptabilité.");
        }
    }

    private void requireValidator(UserAccount actor, UserAccount expected, String level, CashRequest request) {
        if (request.getRequester() != null && request.getRequester().getId().equals(actor.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Le demandeur ne peut pas valider sa propre demande.");
        }
        boolean expectedActor = expected != null && expected.getId().equals(actor.getId());
        boolean expectedAccounting = expected != null
                && (expected.getRole() == AccountRole.COMPTABLE
                        || expected.getRole() == AccountRole.ADJOINT_COMPTABLE);
        boolean actorAccounting = actor.getRole() == AccountRole.COMPTABLE
                || actor.getRole() == AccountRole.ADJOINT_COMPTABLE;
        boolean accountingSubstitute = expectedAccounting && actorAccounting;
        if (!expectedActor && !accountingSubstitute) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Seul l'intervenant " + level + " désigné dans le circuit peut prendre cette décision.");
        }
    }

    private void requireRequester(UserAccount actor, CashRequest request) {
        if (request.getRequester() == null || !request.getRequester().getId().equals(actor.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le demandeur peut modifier cette demande.");
        }
    }

    private void requireVisible(UserAccount viewer, CashRequest request) {
        if (!canSeeAllRequests(viewer)
                && (request.getRequester() == null
                        || (!request.getRequester().getId().equals(viewer.getId())
                                && (request.getValidatorN1() == null
                                        || !request.getValidatorN1().getId().equals(viewer.getId()))
                                && (request.getValidatorN2() == null
                                        || !request.getValidatorN2().getId().equals(viewer.getId()))))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Cette demande n'existe pas.");
        }
    }

    private boolean canSeeAllRequests(UserAccount account) {
        return account.getRole() == AccountRole.DIRECTEUR_GENERAL
                || account.getRole() == AccountRole.COMPTABLE
                || account.getRole() == AccountRole.ADJOINT_COMPTABLE;
    }

    private UserAccount findActiveAccountingOfficer(String message) {
        return accounts.findAll().stream()
                .filter(account -> (account.getRole() == AccountRole.COMPTABLE
                        || account.getRole() == AccountRole.ADJOINT_COMPTABLE)
                        && account.getStatus() == AccountStatus.ACTIVE)
                .sorted(java.util.Comparator.comparingInt(account ->
                        account.getRole() == AccountRole.COMPTABLE ? 0 : 1))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(message));
    }

    private UserAccount findActiveAccount(String email) {
        UserAccount account = accounts.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new AccountNotFoundException("Le compte connecté n'existe plus."));
        if (account.getStatus() != AccountStatus.ACTIVE) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Le compte est désactivé.");
        }
        return account;
    }

    private CashRequest findRequest(UUID id) {
        return requests.findById(id)
                .orElseThrow(() -> new CashRequestNotFoundException(
                        "Aucune demande de caisse ne correspond à l'identifiant " + id + "."));
    }

    private void recordEvent(
            CashRequest request,
            UserAccount actor,
            String action,
            CashRequestStatus previousStatus,
            String reason) {
        events.save(new CashRequestEvent(
                UUID.randomUUID(),
                request.getId(),
                actor.getId(),
                action,
                previousStatus == null ? null : previousStatus.name(),
                request.getStatus().name(),
                reason,
                clock.instant()));
    }

    private void validateRequest(CashRequestPayload request) {
        if (request == null) {
            throw new IllegalArgumentException("Les informations de la demande sont obligatoires.");
        }
        if (request.startDate() != null && request.endDate() != null
                && request.endDate().isBefore(request.startDate())) {
            throw new IllegalArgumentException("La date de fin doit être supérieure ou égale à la date de début.");
        }
    }
}
