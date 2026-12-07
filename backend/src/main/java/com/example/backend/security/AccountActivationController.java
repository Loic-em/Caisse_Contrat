package com.example.backend.security;

import com.example.backend.accounts.AccountActivationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/activate")
public class AccountActivationController {

    private final AccountActivationService service;

    public AccountActivationController(AccountActivationService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void activate(@Valid @RequestBody ActivationPayload payload) {
        service.activate(payload.token(), payload.password());
    }

    public record ActivationPayload(
            @NotBlank(message = "Le lien d’activation est incomplet.") String token,
            @NotBlank(message = "Le mot de passe est obligatoire.")
            @Size(min = 12, max = 128, message = "Le mot de passe doit contenir entre 12 et 128 caractères.")
            String password) {
    }
}
