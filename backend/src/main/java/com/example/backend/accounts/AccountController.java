package com.example.backend.accounts;

import jakarta.validation.Valid;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import com.example.backend.contracts.ContractType;
import com.example.backend.contracts.EmploymentContract;
import com.example.backend.contracts.EmploymentContractRepository;
import com.example.backend.journal.ApplicationAuditEventService;
import org.springframework.http.HttpStatus;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final AccountService service;
    private final AccountActivationService activationService;
    private final EmployeeIdentifierGenerator identifierGenerator;
    private final EmployeePhotoService photoService;
    private final EmploymentContractRepository contracts;
    private final ApplicationAuditEventService auditEvents;

    public AccountController(
            AccountService service,
            AccountActivationService activationService,
            EmployeeIdentifierGenerator identifierGenerator,
            EmployeePhotoService photoService,
            EmploymentContractRepository contracts,
            ApplicationAuditEventService auditEvents) {
        this.service = service;
        this.activationService = activationService;
        this.identifierGenerator = identifierGenerator;
        this.photoService = photoService;
        this.contracts = contracts;
        this.auditEvents = auditEvents;
    }

    /** Liste les comptes nécessaires à l'affichage de l'organigramme aux utilisateurs connectés. */
    @GetMapping
    @Transactional(readOnly = true)
    public List<AccountResponse> list() {
        return service.findAll().stream()
                .map(account -> AccountResponse.from(account, service.hasDualProfile(account)))
                .toList();
    }

    @GetMapping("/directory")
    @Transactional(readOnly = true)
    public List<EmployeeDirectoryEntry> directory(Authentication authentication) {
        UserAccount actor = service.getByEmail(authentication.getName());
        if (actor.getRole() != AccountRole.ADMINISTRATEUR && actor.getRole() != AccountRole.COMPTABLE) {
            throw new org.springframework.web.server.ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "L’annuaire des employés est réservé à l’administration et à la comptabilité.");
        }

        List<UserAccount> employees = service.findAll().stream()
                .filter(account -> account.getRole() != AccountRole.ADMINISTRATEUR)
                .toList();
        Map<UUID, ContractType> latestContractType = new LinkedHashMap<>();
        List<UUID> employeeIds = employees.stream().map(UserAccount::getId).toList();
        var photoIds = photoService.existingAccountIds(employeeIds);
        if (!employees.isEmpty()) {
            contracts.findAllByEmployee_IdInAndArchivedAtIsNullOrderByUpdatedAtDesc(
                            employeeIds)
                    .forEach(contract -> latestContractType.putIfAbsent(
                            contract.getEmployee().getId(),
                            contract.getType()));
        }
        return employees.stream()
                .map(account -> new EmployeeDirectoryEntry(
                        account.getId(),
                        account.getEmployeeId(),
                        account.getFirstName(),
                        account.getLastName(),
                        account.getEmail(),
                        account.getDepartment(),
                        account.getJobTitle(),
                        account.getRole(),
                        account.getStatus(),
                        account.getCreatedAt(),
                        latestContractType.get(account.getId()),
                        photoIds.contains(account.getId())))
                .toList();
    }

    @GetMapping("/{id}/photo")
    public ResponseEntity<ByteArrayResource> photo(@PathVariable UUID id) {
        var photo = photoService.get(id);
        if (photo.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        var image = photo.get();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.contentType()))
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=300")
                .body(new ByteArrayResource(image.bytes()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public AccountResponse create(
            @Valid @RequestBody AccountPayload payload,
            Authentication authentication) {
        EmployeePhotoService.Photo photo = photoService.decodeDataUrl(payload.photoDataUrl());
        String employeeId = identifierGenerator.next(payload.department());
        UserAccount account = activationService.createAndSendActivation(
                payload.toAccountRequest(employeeId),
                photo);
        auditEvents.recordAccountAction(authentication.getName(), "ACCOUNT_CREATED", account.getId(),
                "Création et invitation par l’administration.");
        return AccountResponse.from(account, service.hasDualProfile(account));
    }

    @PutMapping("/{id}")
    @Transactional
    public AccountResponse update(
            @PathVariable UUID id,
            @Valid @RequestBody AccountPayload payload,
            Authentication authentication) {
        UserAccount current = service.get(id);
        boolean activationEmailChanged = current.getStatus() == AccountStatus.PENDING
                && !current.getEmail().equalsIgnoreCase(payload.email());
        if (current.getEmail().equalsIgnoreCase(authentication.getName())
                && (current.getRole() != payload.role()
                        || !Objects.equals(managerId(current.getManagerN1()), payload.managerN1Id())
                        || !Objects.equals(managerId(current.getManagerN2()), payload.managerN2Id()))) {
            throw new IllegalArgumentException("Vous ne pouvez pas modifier votre propre rôle ou votre hiérarchie.");
        }
        UserAccount account = service.update(id, payload.toAccountRequest());
        if (payload.photoDataUrl() != null && !payload.photoDataUrl().isBlank()) {
            photoService.store(account, photoService.decodeDataUrl(payload.photoDataUrl()));
        }
        if (activationEmailChanged) {
            activationService.resendActivation(account);
        }
        auditEvents.recordAccountAction(authentication.getName(), "ACCOUNT_UPDATED", account.getId(),
                activationEmailChanged
                        ? "Mise à jour du compte en attente et nouvelle invitation envoyée."
                        : "Mise à jour des informations ou de la hiérarchie.");
        return AccountResponse.from(account, service.hasDualProfile(account));
    }

    @PatchMapping("/{id}/deactivate")
    @Transactional
    public AccountResponse deactivate(@PathVariable UUID id, Authentication authentication) {
        UserAccount account = service.get(id);
        if (account.getEmail().equalsIgnoreCase(authentication.getName())) {
            throw new IllegalArgumentException("Vous ne pouvez pas désactiver le compte utilisé pour cette session.");
        }
        UserAccount deactivated = service.deactivate(id);
        auditEvents.recordAccountAction(authentication.getName(), "ACCOUNT_SUSPENDED", id,
                "Compte suspendu par l’administration.");
        return AccountResponse.from(deactivated, service.hasDualProfile(deactivated));
    }

    @PatchMapping("/{id}/reactivate")
    @Transactional
    public AccountResponse reactivate(@PathVariable UUID id, Authentication authentication) {
        UserAccount reactivated = service.reactivate(id);
        if (reactivated.getStatus() == AccountStatus.PENDING) {
            activationService.resendActivation(reactivated);
        }
        auditEvents.recordAccountAction(authentication.getName(), "ACCOUNT_REACTIVATED", id,
                reactivated.getStatus() == AccountStatus.PENDING
                        ? "Compte restauré en attente ; nouvelle invitation envoyée."
                        : "Compte réactivé par l’administration.");
        return AccountResponse.from(reactivated, service.hasDualProfile(reactivated));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public AccountResponse archive(@PathVariable UUID id, Authentication authentication) {
        UserAccount account = service.get(id);
        if (account.getEmail().equalsIgnoreCase(authentication.getName())) {
            throw new IllegalArgumentException("Vous ne pouvez pas archiver le compte utilisé pour cette session.");
        }
        UserAccount archived = service.archive(id);
        activationService.invalidateActivation(id);
        auditEvents.recordAccountAction(authentication.getName(), "ACCOUNT_ARCHIVED", id,
                "Compte archivé ; son historique est conservé.");
        return AccountResponse.from(archived, service.hasDualProfile(archived));
    }

    private UUID managerId(UserAccount manager) {
        return manager == null ? null : manager.getId();
    }
}
