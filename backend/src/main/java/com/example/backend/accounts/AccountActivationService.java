package com.example.backend.accounts;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountActivationService {

    private static final Duration TOKEN_LIFETIME = Duration.ofHours(24);
    private final AccountService accounts;
    private final AccountActivationTokenRepository tokens;
    private final ObjectProvider<JavaMailSender> mailSenders;
    private final PasswordEncoder passwordEncoder;
    private final EmployeePhotoService photos;
    private final Clock clock;
    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${app.mail.from:}")
    private String mailFrom;

    @Value("${app.frontend-url:http://localhost:5173}")
    private String frontendUrl;

    @Autowired
    public AccountActivationService(
            AccountService accounts,
            AccountActivationTokenRepository tokens,
            ObjectProvider<JavaMailSender> mailSenders,
            PasswordEncoder passwordEncoder,
            EmployeePhotoService photos) {
        this(accounts, tokens, mailSenders, passwordEncoder, photos, Clock.systemUTC());
    }

    AccountActivationService(
            AccountService accounts,
            AccountActivationTokenRepository tokens,
            ObjectProvider<JavaMailSender> mailSenders,
            PasswordEncoder passwordEncoder,
            EmployeePhotoService photos,
            Clock clock) {
        this.accounts = accounts;
        this.tokens = tokens;
        this.mailSenders = mailSenders;
        this.passwordEncoder = passwordEncoder;
        this.photos = photos;
        this.clock = clock;
    }

    @Transactional
    public UserAccount createAndSendActivation(
            AccountRequest request,
            EmployeePhotoService.Photo photo) {
        UserAccount account = accounts.createPendingAccount(request);
        photos.store(account, photo);
        sendActivation(account);
        return account;
    }

    @Transactional
    public void resendActivation(UserAccount account) {
        if (account.getStatus() != AccountStatus.PENDING) {
            throw new IllegalArgumentException("Seuls les comptes en attente d’activation peuvent recevoir une nouvelle invitation.");
        }
        sendActivation(account);
    }

    @Transactional
    public void invalidateActivation(UUID accountId) {
        tokens.deleteByAccount_Id(accountId);
    }

    @Transactional
    public void activate(String rawToken, String password) {
        String hash = sha256(rawToken);
        AccountActivationToken token = tokens.findById(hash)
                .orElseThrow(() -> new IllegalArgumentException("Le lien d’activation est invalide ou a déjà été utilisé."));
        Instant now = clock.instant();
        if (!token.getExpiresAt().isAfter(now)) {
            throw new IllegalArgumentException("Le lien d’activation a expiré. Demandez à l’administrateur de renvoyer l’invitation.");
        }
        UserAccount account = token.getAccount();
        if (account.getStatus() != AccountStatus.PENDING) {
            throw new IllegalArgumentException("Ce compte n’attend plus d’activation.");
        }
        account.activateWithPassword(passwordEncoder.encode(password));
        tokens.delete(token);
    }

    private void sendActivation(UserAccount account) {
        if (mailHost == null || mailHost.isBlank() || mailFrom == null || mailFrom.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "La création de compte est indisponible : configurez MAIL_HOST et MAIL_FROM pour envoyer l’invitation.");
        }

        byte[] tokenBytes = new byte[32];
        secureRandom.nextBytes(tokenBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
        Instant now = clock.instant();
        tokens.deleteByAccount_Id(account.getId());
        tokens.save(new AccountActivationToken(
                sha256(rawToken),
                account,
                now.plus(TOKEN_LIFETIME),
                now));

        String activationUrl = frontendUrl.replaceAll("/+$", "")
                + "/activation?token="
                + java.net.URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(account.getEmail());
        message.setSubject("Activez votre compte Digin Factory");
        message.setText("""
                Bonjour %s,

                Votre compte Digin Factory a été créé.
                Identifiant de connexion : %s
                Matricule : %s

                Choisissez votre mot de passe à l’aide de ce lien à usage unique, valable 24 heures :
                %s

                Aucun mot de passe n’est envoyé par e-mail.
                """.formatted(account.getFirstName(), account.getEmail(), account.getEmployeeId(), activationUrl));
        try {
            JavaMailSender mailSender = mailSenders.getIfAvailable();
            if (mailSender == null) {
                throw new ResponseStatusException(
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "Aucun service d’envoi d’e-mail n’est configuré.");
            }
            mailSender.send(message);
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Le compte n’a pas été créé car l’invitation n’a pas pu être envoyée. Vérifiez la configuration SMTP.",
                    exception);
        }
    }

    private String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 n’est pas disponible.", exception);
        }
    }
}
