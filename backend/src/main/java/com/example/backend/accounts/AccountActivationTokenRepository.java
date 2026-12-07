package com.example.backend.accounts;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AccountActivationTokenRepository extends JpaRepository<AccountActivationToken, String> {

    void deleteByAccount_Id(java.util.UUID accountId);
}
