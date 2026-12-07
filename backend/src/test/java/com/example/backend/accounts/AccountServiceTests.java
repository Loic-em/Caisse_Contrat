package com.example.backend.accounts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional
class AccountServiceTests {

    @Autowired
    private AccountService accountService;

    @Autowired
    private UserAccountRepository accountRepository;

    @Test
    void createsDirectorGeneralWithoutManagers() {
        UserAccount director = accountService.create(request(
                "DG-001", "DG", "Digin", "dg@digin.example",
                AccountRole.DIRECTEUR_GENERAL, null, null));

        assertNull(director.getManagerN1());
        assertNull(director.getManagerN2());
    }

    @Test
    void createsEmployeeWithDirectorAsN1AndNoN2() {
        UserAccount director = createDirector();

        UserAccount employee = accountService.create(request(
                "EMP-001", "Awa", "Kone", "awa@digin.example",
                null, director.getId(), null));

        assertEquals(director.getId(), employee.getManagerN1().getId());
        assertNull(employee.getManagerN2());
    }

    @Test
    void createsAdministratorWithoutOperationalManagers() {
        UserAccount administrator = accountService.create(request(
                "ADMIN-001", "Moussa", "Ndiaye", "admin@digin.example",
                AccountRole.ADMINISTRATEUR, null, null));

        assertNull(administrator.getManagerN1());
        assertNull(administrator.getManagerN2());
    }

    @Test
    void createsInitialAdministratorBeforeOrganizationalHierarchyExists() {
        UserAccount administrator = accountService.createInitialAdministratorWithPassword(request(
                "ADMIN-001", "Administrateur", "Initial", "admin@digin.example",
                AccountRole.ADMINISTRATEUR, null, null), "hashed-password");

        assertNull(administrator.getManagerN1());
        assertNull(administrator.getManagerN2());
    }

    @Test
    void requiresN2ToMatchTheN1ManagersOwnN1() {
        UserAccount director = createDirector();
        UserAccount manager = accountService.create(request(
                "MGR-001", "Moussa", "Diop", "moussa@digin.example",
                null, director.getId(), null));

        assertThrows(IllegalArgumentException.class, () -> accountService.create(request(
                "EMP-002", "Awa", "Kone", "awa2@digin.example",
                null, manager.getId(), manager.getId())));
    }

    @Test
    void deactivatesWithoutDeletingTheAccount() {
        long accountsBefore = accountRepository.count();
        UserAccount director = createDirector();

        UserAccount deactivated = accountService.deactivate(director.getId());

        assertEquals(AccountStatus.DISABLED, deactivated.getStatus());
        assertEquals(deactivated.getId(), accountService.get(deactivated.getId()).getId());
        assertEquals(accountsBefore + 1, accountRepository.count());
    }

    @Test
    void rejectsDuplicateEmailWithoutCaseSensitivity() {
        createDirector();

        assertThrows(IllegalArgumentException.class, () -> accountService.create(request(
                "DG-002", "Autre", "Direction", "DG@DIGIN.EXAMPLE",
                AccountRole.DIRECTEUR_GENERAL, null, null)));
    }

    @Test
    void rejectsMissingN1ForNonDirector() {
        assertThrows(IllegalArgumentException.class, () -> accountService.create(request(
                "EMP-003", "Awa", "Kone", "awa3@digin.example",
                null, null, null)));
    }

    @Test
    void rejectsAdministratorLinkedToOperationalHierarchy() {
        UserAccount director = createDirector();

        assertThrows(IllegalArgumentException.class, () -> accountService.create(request(
                "ADMIN-002", "Administrateur", "Autre", "admin2@digin.example",
                AccountRole.ADMINISTRATEUR, director.getId(), null)));
    }

    @Test
    void updatesAdministratorWithoutRequiringManagers() {
        UserAccount administrator = accountService.create(request(
                "ADMIN-003", "Administrateur", "Initial", "admin3@digin.example",
                AccountRole.ADMINISTRATEUR, null, null));

        UserAccount updated = accountService.update(administrator.getId(), request(
                "ADMIN-003", "Administrateur", "Mis à jour", "admin3@digin.example",
                AccountRole.ADMINISTRATEUR, null, null));

        assertEquals("Mis à jour", updated.getLastName());
        assertNull(updated.getManagerN1());
        assertNull(updated.getManagerN2());
    }

    @Test
    void createsEmployeeAsActiveAccountForAdministratorManagedProvisioning() {
        UserAccount director = createDirector();

        UserAccount employee = accountService.createWithPassword(request(
                "EMP-004", "Awa", "Kone", "awa.direct@digin.example",
                null, director.getId(), null), "hashed-password");

        assertEquals(AccountStatus.ACTIVE, employee.getStatus());
        assertEquals(director.getId(), employee.getManagerN1().getId());
    }

    @Test
    void restoresArchivedAccountWithoutPasswordToPendingActivation() {
        UserAccount pending = accountService.createPendingAccount(request(
                "PENDING-001", "Awa", "Kone", "awa.pending@digin.example",
                AccountRole.DIRECTEUR_GENERAL, null, null));
        accountService.archive(pending.getId());

        UserAccount restored = accountService.reactivate(pending.getId());

        assertEquals(AccountStatus.PENDING, restored.getStatus());
        assertNull(restored.getPasswordHash());
        assertNull(restored.getArchivedAt());
    }

    private UserAccount createDirector() {
        return accountService.create(request(
                "DG-001", "DG", "Digin", "dg@digin.example",
                AccountRole.DIRECTEUR_GENERAL, null, null));
    }

    private AccountRequest request(
            String employeeId,
            String firstName,
            String lastName,
            String email,
            AccountRole role,
            UUID managerN1Id,
            UUID managerN2Id) {
        return new AccountRequest(
                employeeId,
                firstName,
                lastName,
                email,
                "Direction",
                "Responsable",
                role,
                managerN1Id,
                managerN2Id);
    }
}
