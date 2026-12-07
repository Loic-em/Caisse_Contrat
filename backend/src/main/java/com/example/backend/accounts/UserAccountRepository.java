package com.example.backend.accounts;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserAccountRepository extends JpaRepository<UserAccount, UUID> {

    boolean existsByEmployeeIdAndIdNot(String employeeId, UUID id);

    boolean existsByEmailAndIdNot(String email, UUID id);

    boolean existsByEmployeeId(String employeeId);

    boolean existsByEmail(String email);

    boolean existsByRole(AccountRole role);

    boolean existsByRoleAndActiveTrue(AccountRole role);

    boolean existsByManagerN1_IdOrManagerN2_Id(UUID managerN1Id, UUID managerN2Id);

    boolean existsByManagerN1_Id(UUID managerN1Id);

    boolean existsByManagerN2_Id(UUID managerN2Id);

    @Query(value = "SELECT nextval('employee_id_seq')", nativeQuery = true)
    long nextEmployeeIdSequence();

    @EntityGraph(attributePaths = {"managerN1", "managerN2"})
    Optional<UserAccount> findByEmailIgnoreCase(String email);

    @EntityGraph(attributePaths = {"managerN1", "managerN2"})
    Optional<UserAccount> findByEmployeeId(String employeeId);

    @Override
    @EntityGraph(attributePaths = {"managerN1", "managerN2"})
    List<UserAccount> findAll();

    @Override
    @EntityGraph(attributePaths = {"managerN1", "managerN2"})
    Optional<UserAccount> findById(UUID id);
}