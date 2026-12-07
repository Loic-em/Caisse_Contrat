package com.example.backend.cash;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.backend.accounts.AccountRequest;
import com.example.backend.accounts.AccountRole;
import com.example.backend.accounts.AccountStatus;
import com.example.backend.accounts.AccountService;
import com.example.backend.accounts.UserAccount;
import com.example.backend.security.UserSignature;
import com.example.backend.security.UserSignatureRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@Transactional
class CashRequestControllerTests {

    @Autowired
    private CashRequestService cashRequestService;

    @Autowired
    private CashRequestRepository cashRequestRepository;

    @Autowired
    private CashRequestEventRepository eventRepository;

    @Autowired
    private CashVoucherService cashVoucherService;

    @Autowired
    private CashVoucherRepository cashVoucherRepository;

    @Autowired
    private CashVoucherVisaRepository cashVoucherVisaRepository;

    @Autowired
    private UserSignatureRepository userSignatureRepository;

    @Autowired
    private AccountService accountService;

    @Test
    void createsCashRequestAsDraftOwnedByTheAuthenticatedUser() {
        long requestsBefore = cashRequestRepository.count();
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount requester = createEmployee("EMP-001", "awa", director, null);

        CashRequestResponse created = cashRequestService.create(
                payload("Mission partenaires"), requester.getEmail());

        assertNotNull(created.id());
        assertEquals("Mission partenaires", created.subject());
        assertEquals(CashRequestStatus.DRAFT, created.status());
        assertEquals(requester.getId(), created.requesterId());
        assertNull(created.finalAmount());
        assertEquals(requestsBefore + 1, cashRequestRepository.count());
        assertEquals(1, eventsFor(created.id()).size());
    }

    @Test
    void routesRequestThroughBothManagersBeforeAccountingReview() {
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount manager = createEmployee("MGR-001", "manager1", director, null);
        UserAccount requester = createEmployee("EMP-001", "employee1", manager, director);
        UserAccount accountant = createAccountant("ACC-001", "accountant1", director);

        CashRequestResponse created = cashRequestService.create(
                payload("Mission terrain"), requester.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), requester.getEmail());
        CashRequestResponse firstApproval = cashRequestService.approve(submitted.id(), manager.getEmail());
        CashRequestResponse secondApproval = cashRequestService.approve(firstApproval.id(), director.getEmail());
        CashRequestResponse amountSet = cashRequestService.setFinalAmount(
                secondApproval.id(), new BigDecimal("240000"), "Montant fixé par la comptabilité", accountant.getEmail());

        assertEquals(CashRequestStatus.SOUMISE, submitted.status());
        assertEquals(CashRequestStatus.VALIDEE_N1, firstApproval.status());
        assertEquals(CashRequestStatus.VALIDEE, secondApproval.status());
        assertEquals(CashRequestStatus.MONTANT_ARRETE, amountSet.status());
        assertEquals(new BigDecimal("240000"), amountSet.finalAmount());
        assertEquals(5, eventsFor(created.id()).size());
    }

    @Test
    void routesDirectlyToAccountingWhenDirectorGeneralIsTheN1() {
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount requester = createEmployee("EMP-001", "employee1", director, null);

        CashRequestResponse created = cashRequestService.create(
                payload("Mission terrain"), requester.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), requester.getEmail());
        CashRequestResponse approved = cashRequestService.approve(submitted.id(), director.getEmail());

        assertEquals(CashRequestStatus.VALIDEE, approved.status());
        assertEquals(director.getId(), approved.validatorN1Id());
        assertNull(approved.validatorN2Id());
    }

    @Test
    void rejectsSelfApprovalAndRequestsOutsideTheViewersPerimeter() {
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount manager = createEmployee("MGR-001", "manager1", director, null);
        UserAccount requester = createEmployee("EMP-001", "employee1", manager, director);
        UserAccount otherEmployee = createEmployee("EMP-002", "employee2", manager, director);

        CashRequestResponse created = cashRequestService.create(
                payload("Mission terrain"), requester.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), requester.getEmail());

        assertThrows(ResponseStatusException.class,
                () -> cashRequestService.approve(submitted.id(), requester.getEmail()));
        assertEquals(0, cashRequestService.findAll(otherEmployee.getEmail()).size());
        assertEquals(1, cashRequestService.findAll(manager.getEmail()).size());
    }

    @Test
    void rejectsCashRequestWithEndDateBeforeStartDate() {
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount requester = createEmployee("EMP-001", "awa", director, null);
        CashRequestPayload invalidPayload = new CashRequestPayload(
                "Mission partenaires",
                "Dakar",
                LocalDate.of(2026, 11, 25),
                LocalDate.of(2026, 11, 20),
                "Transport",
                null);

        IllegalArgumentException exception = assertThrows(IllegalArgumentException.class,
                () -> cashRequestService.create(invalidPayload, requester.getEmail()));

        assertEquals("La date de fin doit être supérieure ou égale à la date de début.", exception.getMessage());
    }

    @Test
    void emitsNumberedVoucherOnlyAfterAccountingHasFixedTheAmount() {
        long vouchersBefore = cashVoucherRepository.count();
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount manager = createEmployee("MGR-001", "manager1", director, null);
        UserAccount requester = createEmployee("EMP-001", "employee1", manager, director);
        UserAccount accountant = createAccountant("ACC-001", "accountant1", director);

        CashRequestResponse created = cashRequestService.create(
                payload("Mission terrain"), requester.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), requester.getEmail());
        CashRequestResponse firstApproval = cashRequestService.approve(submitted.id(), manager.getEmail());
        CashRequestResponse secondApproval = cashRequestService.approve(firstApproval.id(), director.getEmail());
        CashRequestResponse amountSet = cashRequestService.setFinalAmount(
                secondApproval.id(), new BigDecimal("240000"), "Montant fixé", accountant.getEmail());

        CashVoucherResponse voucher = cashVoucherService.issue(
                amountSet.id(), "Avance pour mission terrain", CashVoucherType.SORTIE, accountant.getEmail());

        assertTrue(voucher.voucherNumber().matches("\\d{6}"));
        assertEquals(CashVoucherType.SORTIE, voucher.type());
        assertEquals(CashVoucherStatus.EMIS, voucher.status());
        assertEquals(CashRequestStatus.BON_EMIS, voucher.requestStatus());
        assertEquals(new BigDecimal("240000"), voucher.amount());
        assertEquals("deux cent quarante mille francs CFA", voucher.amountInWords());
        assertEquals(vouchersBefore + 1, cashVoucherRepository.count());
        assertEquals(6, eventsFor(amountSet.id()).size());
        assertThrows(IllegalArgumentException.class,
                () -> cashVoucherService.issue(
                        amountSet.id(), "Deuxième émission", CashVoucherType.SORTIE, accountant.getEmail()));

        CashRequestResponse nextRequest = cashRequestService.create(
                payload("Deuxième mission"), requester.getEmail());
        CashRequestResponse nextSubmitted = cashRequestService.submit(nextRequest.id(), requester.getEmail());
        CashRequestResponse nextN1 = cashRequestService.approve(nextSubmitted.id(), manager.getEmail());
        CashRequestResponse nextApproved = cashRequestService.approve(nextN1.id(), director.getEmail());
        CashRequestResponse nextAmount = cashRequestService.setFinalAmount(
                nextApproved.id(), new BigDecimal("100000"), null, accountant.getEmail());
        CashVoucherResponse nextVoucher = cashVoucherService.issue(
                nextAmount.id(), "Seconde avance", CashVoucherType.SORTIE, accountant.getEmail());

        assertEquals(Long.parseLong(voucher.voucherNumber()) + 1,
                Long.parseLong(nextVoucher.voucherNumber()));
        assertEquals(vouchersBefore + 2, cashVoucherRepository.count());
    }

    @Test
    void doesNotIssueVoucherBeforeAccountingHasFixedTheAmount() {
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount requester = createEmployee("EMP-001", "employee1", director, null);
        UserAccount accountant = createAccountant("ACC-001", "accountant1", director);
        CashRequestResponse draft = cashRequestService.create(
                payload("Mission terrain"), requester.getEmail());

        assertThrows(IllegalArgumentException.class,
                () -> cashVoucherService.issue(
                        draft.id(), "Avance mission", CashVoucherType.SORTIE, accountant.getEmail()));
        assertTrue(cashVoucherRepository.findByRequestId(draft.id()).isEmpty());
    }

    @Test
    void requiresThreeDifferentSignedVisasBeforeRecordingDisbursement() {
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount manager = createEmployee("MGR-001", "manager1", director, null);
        UserAccount requester = createEmployee("EMP-001", "employee1", manager, director);
        UserAccount accountant = createAccountant("ACC-001", "accountant1", director);
        saveTestSignature(director);
        saveTestSignature(requester);
        saveTestSignature(accountant);

        CashRequestResponse created = cashRequestService.create(
                payload("Mission terrain"), requester.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), requester.getEmail());
        CashRequestResponse n1 = cashRequestService.approve(submitted.id(), manager.getEmail());
        CashRequestResponse approved = cashRequestService.approve(n1.id(), director.getEmail());
        CashRequestResponse amountSet = cashRequestService.setFinalAmount(
                approved.id(), new BigDecimal("250000"), null, accountant.getEmail());
        CashVoucherResponse issued = cashVoucherService.issue(
                amountSet.id(), "Avance mission", CashVoucherType.SORTIE, accountant.getEmail());

        assertThrows(IllegalArgumentException.class, () -> cashVoucherService.disburse(
                created.id(), CashFundOrigin.NSIA, LocalDate.of(2026, 11, 11), accountant.getEmail()));
        assertThrows(IllegalArgumentException.class, () -> cashVoucherService.sign(
                created.id(), CashVoucherVisaType.BENEFICIAIRE, requester.getEmail(), Instant.now()));

        Instant now = Instant.now();
        CashVoucherResponse withDirectionVisa = cashVoucherService.sign(
                created.id(),
                CashVoucherVisaType.DIRECTION,
                director.getEmail(),
                now);

        CashVoucherResponse withCashVisa = cashVoucherService.sign(
                created.id(),
                CashVoucherVisaType.CAISSE,
                accountant.getEmail(),
                Instant.now());

        assertThrows(ResponseStatusException.class, () -> cashVoucherService.sign(
                created.id(), CashVoucherVisaType.DIRECTION, accountant.getEmail(), Instant.now()));
        assertEquals(2, cashVoucherVisaRepository
                .findAllByVoucherIdOrderBySignedAtAsc(issued.id()).size());
        assertEquals(2, withCashVisa.visas().size());

        CashVoucherResponse withAllVisas = cashVoucherService.sign(
                created.id(), CashVoucherVisaType.BENEFICIAIRE, requester.getEmail(), Instant.now());
        assertEquals(3, withAllVisas.visas().size());

        CashVoucherResponse disbursed = cashVoucherService.disburse(
                created.id(), CashFundOrigin.NSIA, LocalDate.of(2026, 11, 11), accountant.getEmail());

        assertEquals(CashVoucherStatus.DECAISSE, disbursed.status());
        assertEquals(CashRequestStatus.DECAISSEE, disbursed.requestStatus());
        assertEquals(CashFundOrigin.NSIA, disbursed.fundOrigin());
        assertEquals(3, disbursed.visas().size());
        assertEquals(10, eventsFor(created.id()).size());
    }

    private void saveTestSignature(UserAccount account) {
        userSignatureRepository.save(new UserSignature(
                account.getId(),
                new byte[] { (byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a },
                Instant.now()));
    }

    @Test
    void preventsTheRequesterFromIssuingTheirOwnVoucher() {
        UserAccount director = createDirector("DG-001", "dg1");
        UserAccount manager = createEmployee("MGR-001", "manager1", director, null);
        UserAccount requester = createEmployee("EMP-001", "employee1", manager, director);
        UserAccount accountant = createAccountant("ACC-001", "accountant1", director);

        CashRequestResponse created = cashRequestService.create(
                payload("Mission terrain"), requester.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), requester.getEmail());
        CashRequestResponse firstApproval = cashRequestService.approve(submitted.id(), manager.getEmail());
        CashRequestResponse approved = cashRequestService.approve(firstApproval.id(), director.getEmail());
        cashRequestService.setFinalAmount(
                approved.id(), new BigDecimal("250000"), null, accountant.getEmail());

        assertThrows(ResponseStatusException.class,
                () -> cashVoucherService.issue(
                        created.id(), "Avance mission", CashVoucherType.SORTIE, requester.getEmail()));
        assertTrue(cashVoucherRepository.findByRequestId(created.id()).isEmpty());
    }

    @Test
    void nPlusOneRequesterWaitsForNPlusTwoThenAccounting() {
        UserAccount director = createDirector("DG-101", "dg101");
        UserAccount n2 = createEmployee("N2-101", "n2101", director, null);
        UserAccount n1 = createEmployee("N1-101", "n1101", n2, director);
        createEmployee("EMP-101", "employee101", n1, n2);
        UserAccount accountant = createAccountant("ACC-101", "accountant101", director);

        CashRequestResponse created = cashRequestService.create(
                payload("Demande du N+1"), n1.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), n1.getEmail());

        assertEquals(n2.getId(), submitted.validatorN1Id());
        UserAccount assignedAccountant = accountService.get(submitted.validatorN2Id());
        assertTrue(isAccountingOfficer(assignedAccountant));
        assertThrows(ResponseStatusException.class,
                () -> cashRequestService.approve(submitted.id(), assignedAccountant.getEmail()));

        CashRequestResponse n2Approved = cashRequestService.approve(submitted.id(), n2.getEmail());
        assertEquals(CashRequestStatus.VALIDEE_N1, n2Approved.status());
        CashRequestResponse accountingApproved = cashRequestService.approve(
                n2Approved.id(), assignedAccountant.getEmail());
        assertEquals(CashRequestStatus.VALIDEE, accountingApproved.status());
        CashRequestResponse amountFixed = cashRequestService.setFinalAmount(
                accountingApproved.id(), new BigDecimal("150000"), null, assignedAccountant.getEmail());
        assertEquals(CashRequestStatus.MONTANT_ARRETE, amountFixed.status());
    }

    @Test
    void nPlusTwoRequesterStartsDirectlyWithAccounting() {
        UserAccount director = createDirector("DG-201", "dg201");
        UserAccount n2 = createEmployee("N2-201", "n2201", director, null);
        UserAccount n1 = createEmployee("N1-201", "n1201", n2, director);
        createEmployee("EMP-201", "employee201", n1, n2);
        UserAccount accountant = createAccountant("ACC-201", "accountant201", director);

        CashRequestResponse created = cashRequestService.create(
                payload("Demande du N+2"), n2.getEmail());
        CashRequestResponse submitted = cashRequestService.submit(created.id(), n2.getEmail());

        UserAccount assignedAccountant = accountService.get(submitted.validatorN1Id());
        assertTrue(isAccountingOfficer(assignedAccountant));
        assertNull(submitted.validatorN2Id());
        CashRequestResponse accountingApproved = cashRequestService.approve(
                submitted.id(), assignedAccountant.getEmail());
        assertEquals(CashRequestStatus.VALIDEE, accountingApproved.status());
        CashRequestResponse amountFixed = cashRequestService.setFinalAmount(
                accountingApproved.id(), new BigDecimal("175000"), null, assignedAccountant.getEmail());
        assertEquals(CashRequestStatus.MONTANT_ARRETE, amountFixed.status());
    }

    @Test
    void accountantRequesterAwaitsAccountingAmountAfterDirectorApproval() {
        UserAccount director = createDirector("DG-301", "dg301");
        createAccountant("ACC-301", "accountant301", director);

        CashRequestResponse created = cashRequestService.create(
                payload("Demande du Comptable"), "accountant301@digin.example");
        CashRequestResponse submitted = cashRequestService.submit(created.id(), "accountant301@digin.example");
        CashRequestResponse approvedByDirector = cashRequestService.approve(
                submitted.id(), director.getEmail());

        assertEquals(CashRequestStatus.VALIDEE, approvedByDirector.status());
        assertNull(approvedByDirector.finalAmount());
        assertTrue(cashVoucherRepository.findByRequestId(created.id()).isEmpty());
    }

    private java.util.List<CashRequestEvent> eventsFor(java.util.UUID requestId) {
        return eventRepository.findByRequestIdOrderByOccurredAtDesc(requestId);
    }

    private boolean isAccountingOfficer(UserAccount account) {
        return account.getStatus() == AccountStatus.ACTIVE
                && (account.getRole() == AccountRole.COMPTABLE
                        || account.getRole() == AccountRole.ADJOINT_COMPTABLE);
    }

    private CashRequestPayload payload(String subject) {
        LocalDate startDate = LocalDate.now().plusDays(5);
        LocalDate endDate = startDate.plusDays(5);

        return new CashRequestPayload(
                subject,
                "Dakar",
                startDate,
                endDate,
                "Transport",
                "facture.pdf");
    }

    private UserAccount createDirector(String employeeId, String emailPrefix) {
        return accountService.create(account(
                employeeId, emailPrefix, AccountRole.DIRECTEUR_GENERAL, null, null));
    }

    private UserAccount createEmployee(
            String employeeId,
            String emailPrefix,
            UserAccount managerN1,
            UserAccount managerN2) {
        return accountService.create(account(
                employeeId,
                emailPrefix,
                null,
                managerN1 == null ? null : managerN1.getId(),
                managerN2 == null ? null : managerN2.getId()));
    }

    private UserAccount createAccountant(String employeeId, String emailPrefix, UserAccount director) {
        return accountService.create(account(
                employeeId, emailPrefix, AccountRole.COMPTABLE, director.getId(), null));
    }

    private AccountRequest account(
            String employeeId,
            String emailPrefix,
            AccountRole role,
            java.util.UUID managerN1Id,
            java.util.UUID managerN2Id) {
        return new AccountRequest(
                employeeId,
                emailPrefix,
                "Test",
                emailPrefix + "@digin.example",
                "Direction",
                "Collaborateur",
                role,
                managerN1Id,
                managerN2Id);
    }
}
