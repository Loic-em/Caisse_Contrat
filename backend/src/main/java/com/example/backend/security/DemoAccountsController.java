package com.example.backend.security;

import com.example.backend.accounts.AccountResponse;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class DemoAccountsController {

    @GetMapping("/demo-accounts")
    public List<AccountResponse> demoAccounts() {
        return List.of();
    }
}
