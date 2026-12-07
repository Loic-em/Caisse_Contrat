package com.example.backend.accounts;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmployeePhotoRepository extends JpaRepository<EmployeePhoto, UUID> {

    @Query("select photo.accountId from EmployeePhoto photo where photo.accountId in :accountIds")
    Set<UUID> findExistingAccountIds(@Param("accountIds") List<UUID> accountIds);
}
