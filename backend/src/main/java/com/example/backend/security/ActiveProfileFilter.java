package com.example.backend.security;

import com.example.backend.accounts.AccountService;
import com.example.backend.accounts.UserAccount;
import com.example.backend.accounts.UserAccountRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Impose le profil choisi côté serveur pour les actions de demande de caisse
 * des comptes qui cumulent les fonctions d'employé et de validateur.
 */
public class ActiveProfileFilter extends OncePerRequestFilter {
    private final UserAccountRepository accounts;
    private final AccountService accountService;

    public ActiveProfileFilter(UserAccountRepository accounts, AccountService accountService) {
        this.accounts = accounts;
        this.accountService = accountService;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String requiredProfile = requiredProfile(request);
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (requiredProfile != null && authentication != null && authentication.isAuthenticated()
                && !"anonymousUser".equals(authentication.getPrincipal())) {
            UserAccount account = accounts.findByEmailIgnoreCase(authentication.getName()).orElse(null);
            if (account != null && accountService.hasDualProfile(account)) {
                HttpSession session = request.getSession(false);
                Object selected = session == null ? null : session.getAttribute("ACTIVE_PROFILE");
                if (!requiredProfile.equals(selected)) {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.setCharacterEncoding("UTF-8");
                    String profileLabel = "employee".equals(requiredProfile) ? "Employé" : "Validateur";
                    response.getWriter().write("{\"message\":\"Choisissez le profil " + profileLabel
                            + " pour effectuer cette action.\"}");
                    return;
                }
            }
        }
        chain.doFilter(request, response);
    }

    private String requiredProfile(HttpServletRequest request) {
        String basePath = request.getContextPath() + "/api/cash-requests";
        String requestPath = request.getRequestURI();
        if (!requestPath.equals(basePath) && !requestPath.startsWith(basePath + "/")) {
            return null;
        }
        if (HttpMethod.GET.matches(request.getMethod())) return null;
        String path = request.getRequestURI().substring((request.getContextPath() + "/api/cash-requests").length());
        if (path.isEmpty() || path.equals("/") || path.matches("/.+/(submit|cancel)")) return "employee";
        if (path.matches("/.+/(approve|reject)")) return "validator";
        if (HttpMethod.PUT.matches(request.getMethod()) && path.matches("/.+")) return "employee";
        return null;
    }
}
