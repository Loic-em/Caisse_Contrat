package com.example.backend.security;

import com.example.backend.accounts.AccountResponse;
import com.example.backend.accounts.AccountService;
import com.example.backend.accounts.UserAccount;
import com.example.backend.accounts.UserAccountRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import jakarta.validation.Valid;
import com.example.backend.accounts.AccountRole;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String PNG_PREFIX = "data:image/png;base64,";
    private static final int MAX_SIGNATURE_BYTES = 150 * 1024;

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;
    private final UserAccountRepository accounts;
    private final AccountService accountService;
    private final PasswordEncoder passwordEncoder;
    private UserSignatureRepository signatures;

    @Autowired(required = false)
    public void setSignatures(UserSignatureRepository signatures) {
        this.signatures = signatures;
    }

    public AuthController(
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContextRepository,
            UserAccountRepository accounts,
            AccountService accountService,
            PasswordEncoder passwordEncoder) {
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
        this.accounts = accounts;
        this.accountService = accountService;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken());
    }

    @PostMapping("/login")
    public AccountResponse login(
            @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        if (request == null || request.email() == null || request.password() == null) {
            throw new BadCredentialsException("Identifiants invalides.");
        }
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.email().trim(), request.password()));
            // Un nouveau login ne doit pas hériter du profil choisi par l'utilisateur précédent.
            HttpSession previousSession = httpRequest.getSession(false);
            if (previousSession != null) {
                previousSession.removeAttribute("ACTIVE_PROFILE");
            }
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(authentication);
            SecurityContextHolder.setContext(context);
            securityContextRepository.saveContext(context, httpRequest, httpResponse);

            UserAccount account = accounts.findByEmailIgnoreCase(authentication.getName())
                    .orElseThrow(() -> new BadCredentialsException("Identifiants invalides."));
            return AccountResponse.from(account, accountService.hasDualProfile(account));
        } catch (DisabledException exception) {
            UserAccount pendingOrDisabled = accounts.findByEmailIgnoreCase(request.email().trim()).orElse(null);
            if (pendingOrDisabled != null) {
                switch (pendingOrDisabled.getStatus()) {
                    case PENDING -> throw new IllegalStateException(
                            "Votre compte n’est pas encore activé. Contactez l’administrateur.");
                    case REJECTED -> throw new IllegalStateException(
                            "Votre compte n’est pas disponible"
                                    + (pendingOrDisabled.getRejectionReason() != null
                                            ? " : " + pendingOrDisabled.getRejectionReason()
                                            : "."));
                    default -> {
                    }
                }
            }
            throw new BadCredentialsException("Ce compte est désactivé.");
        } catch (BadCredentialsException exception) {
            throw new BadCredentialsException("Adresse e-mail ou mot de passe incorrect.");
        }
    }

    @GetMapping("/me")
    public ResponseEntity<AccountResponse> me(Authentication authentication, HttpSession session) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return accounts.findByEmailIgnoreCase(authentication.getName())
                .filter(account -> account.getStatus() == com.example.backend.accounts.AccountStatus.ACTIVE)
                .map(account -> {
                    boolean dualProfile = accountService.hasDualProfile(account);
                    AccountResponse response = AccountResponse.from(account, dualProfile);
                    String activeProfile = session == null ? null : (String) session.getAttribute("ACTIVE_PROFILE");
                    if (!dualProfile || !"employee".equals(activeProfile) && !"validator".equals(activeProfile)) {
                        activeProfile = null;
                    }
                    return ResponseEntity.ok(new AccountResponse(
                            response.id(), response.employeeId(), response.firstName(), response.lastName(),
                            response.email(), response.department(), response.jobTitle(), response.role(),
                            response.status(), response.managerN1Id(), response.managerN1Name(),
                            response.managerN2Id(), response.managerN2Name(), response.hasDualProfile(),
                            activeProfile, response.rejectionReason(), response.createdAt(), response.deactivatedAt()));
                })
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED).build());
    }

    /** Enregistre côté serveur le profil choisi par un compte réellement rattaché comme N+1/N+2. */
    @PostMapping("/profile")
    public Map<String, String> selectProfile(
            @RequestBody ProfileRequest request,
            Authentication authentication,
            HttpSession session) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new BadCredentialsException("Connectez-vous pour continuer.");
        }
        if (request == null || !("employee".equals(request.profile()) || "validator".equals(request.profile()))) {
            throw new IllegalArgumentException("Choisissez un profil valide.");
        }
        UserAccount account = accounts.findByEmailIgnoreCase(authentication.getName())
                .filter(a -> a.getStatus() == com.example.backend.accounts.AccountStatus.ACTIVE)
                .orElseThrow(() -> new BadCredentialsException("Compte actif introuvable."));
        if (!accountService.hasDualProfile(account)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Ce compte ne dispose pas du double profil Employé / Validateur.");
        }
        session.setAttribute("ACTIVE_PROFILE", request.profile());
        return Map.of("activeProfile", request.profile());
    }

    @PostMapping("/reauthenticate")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reauthenticate(
            @RequestBody ReauthenticationRequest request,
            Authentication authentication,
            HttpSession session) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new BadCredentialsException("Connectez-vous pour continuer.");
        }
        if (request == null || request.password() == null || request.password().isBlank()) {
            throw new BadCredentialsException("Saisissez votre mot de passe pour confirmer votre identité.");
        }
        UserAccount account = accounts.findByEmailIgnoreCase(authentication.getName())
                .orElseThrow(() -> new BadCredentialsException("Compte introuvable."));
        if (!passwordEncoder.matches(request.password(), account.getPasswordHash())) {
            throw new BadCredentialsException("Le mot de passe saisi est incorrect.");
        }
        if (session != null) {
            String reauthenticatedAt = Instant.now().toString();
            session.setAttribute("REAUTHENTICATED_AT", reauthenticatedAt);
            session.setAttribute("cashVisaReauthenticatedBy", authentication.getName());
            session.setAttribute("cashVisaReauthenticatedAt", reauthenticatedAt);
        }
    }

    @GetMapping("/signature")
    public Map<String, Object> getSignature(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new BadCredentialsException("Connectez-vous pour continuer.");
        }
        UserAccount account = accounts.findByEmailIgnoreCase(authentication.getName())
                .orElseThrow(() -> new BadCredentialsException("Compte introuvable."));
        if (account.getRole() == AccountRole.ADMINISTRATEUR) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Les administrateurs n'ont pas accès aux signatures.");
        }
        if (signatures == null) {
            return Map.of();
        }
        return signatures.findById(account.getId())
                .<Map<String, Object>>map(sig -> Map.of(
                        "dataUrl", PNG_PREFIX + Base64.getEncoder().encodeToString(sig.getSignaturePng()),
                        "updatedAt", Instant.now().toString()))
                .orElseGet(Map::of);
    }

    @PutMapping("/signature")
public Map<String, Object> saveSignature(
        @RequestBody SignatureRequest request,
        Authentication authentication) {

    if (authentication == null || !authentication.isAuthenticated()) {
        throw new BadCredentialsException("Connectez-vous pour continuer.");
    }

    UserAccount account = accounts.findByEmailIgnoreCase(authentication.getName())
            .orElseThrow(() -> new BadCredentialsException("Compte introuvable."));

    // Les administrateurs ne peuvent pas enregistrer de signature
    if (account.getRole() == AccountRole.ADMINISTRATEUR) {
        throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Les administrateurs ne peuvent pas enregistrer de signature.");
    }

    if (request == null
            || request.dataUrl() == null
            || !request.dataUrl().startsWith(PNG_PREFIX)) {
        throw new IllegalArgumentException(
                "La signature doit être une image PNG valide.");
    }

    byte[] decoded;

    try {
        decoded = Base64.getDecoder()
                .decode(request.dataUrl().substring(PNG_PREFIX.length()));
    } catch (IllegalArgumentException exception) {
        throw new IllegalArgumentException(
                "Le format de la signature est invalide.");
    }

    // Vérifie qu'il s'agit réellement d'une image PNG lisible
    try {
        java.awt.image.BufferedImage image =
                javax.imageio.ImageIO.read(
                        new java.io.ByteArrayInputStream(decoded));

        if (image == null) {
            throw new IllegalArgumentException(
                    "La signature doit être une image PNG valide.");
        }
    } catch (java.io.IOException exception) {
        throw new IllegalArgumentException(
                "La signature doit être une image PNG valide.");
    }

    if (decoded.length == 0 || decoded.length > MAX_SIGNATURE_BYTES) {
        throw new IllegalArgumentException(
                "La taille de la signature est invalide.");
    }

    Instant now = Instant.now();

    if (signatures != null) {
        UserSignature entity = signatures.findById(account.getId())
                .orElseGet(() ->
                        new UserSignature(account.getId(), decoded, now));

        entity.update(decoded, now);
        signatures.save(entity);
    }

    return Map.of(
            "dataUrl", request.dataUrl(),
            "updatedAt", now.toString());
}

    public record LoginRequest(String email, String password) {
    }

    public record ProfileRequest(String profile) {
    }

    public record ReauthenticationRequest(String password) {
    }

    public record SignatureRequest(String dataUrl) {
    }
}
