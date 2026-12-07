package com.example.backend.contracts;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmploymentContractRepository extends JpaRepository<EmploymentContract, UUID> {

    List<EmploymentContract> findAllByOrderByUpdatedAtDesc();

    List<EmploymentContract> findAllByArchivedAtIsNullOrderByUpdatedAtDesc();

    List<EmploymentContract> findAllByEmployeeIdOrderByUpdatedAtDesc(UUID employeeId);

    List<EmploymentContract> findAllByEmployeeIdAndArchivedAtIsNullOrderByUpdatedAtDesc(UUID employeeId);

    List<EmploymentContract> findAllByEmployee_IdInAndArchivedAtIsNullOrderByUpdatedAtDesc(
            List<UUID> employeeIds);

    Optional<EmploymentContract> findByIdAndEmployeeId(UUID id, UUID employeeId);
}
