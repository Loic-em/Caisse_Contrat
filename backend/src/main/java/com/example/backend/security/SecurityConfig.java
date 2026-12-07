package com.example.backend.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import com.example.backend.accounts.AccountService;
import com.example.backend.accounts.UserAccountRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

@Configuration
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            SecurityContextRepository securityContextRepository,
            UserAccountRepository accounts,
            AccountService accountService) throws Exception {
        CookieCsrfTokenRepository csrfTokenRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();

        http
                .cors(cors -> { })
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokenRepository)
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
                .securityContext(context -> context.securityContextRepository(securityContextRepository))
                .addFilterAfter(new ActiveProfileFilter(accounts, accountService), AnonymousAuthenticationFilter.class)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers(HttpMethod.GET,
                                "/api/auth/csrf",
                                "/api/auth/me",
                                "/api/auth/demo-accounts").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/activate").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/accounts").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/accounts/directory")
                        .hasAnyRole("ADMINISTRATEUR", "COMPTABLE")
                        .requestMatchers(HttpMethod.GET, "/api/accounts/*/photo").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/journal").hasRole("ADMINISTRATEUR")
                        .requestMatchers(HttpMethod.POST, "/api/journal/navigation").authenticated()
                        .requestMatchers(HttpMethod.DELETE, "/api/contracts/**").hasRole("COMPTABLE")
                        .requestMatchers(HttpMethod.POST, "/api/contracts").hasRole("COMPTABLE")
                        .requestMatchers(HttpMethod.PUT, "/api/contracts/**").hasRole("COMPTABLE")
                        .requestMatchers("/api/accounts/**").hasRole("ADMINISTRATEUR")
                        .requestMatchers("/api/contracts/**")
                        .hasAnyRole("DIRECTEUR_GENERAL", "COMPTABLE", "ADJOINT_COMPTABLE", "USER")
                        .requestMatchers("/api/cash-requests/**")
                        .hasAnyRole("DIRECTEUR_GENERAL", "COMPTABLE", "ADJOINT_COMPTABLE", "USER")
                        .anyRequest().authenticated())
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, exception) -> {
                            response.setStatus(401);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.getWriter().write("{\"message\":\"Connectez-vous pour continuer.\"}");
                        })
                        .accessDeniedHandler((request, response, exception) -> {
                            response.setStatus(403);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.getWriter().write(
                                    "{\"message\":\"Vous n'avez pas l'autorisation d'effectuer cette action.\"}");
                        }))
                .logout(logout -> logout
                        .logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler((request, response, authentication) -> response.setStatus(204)));

        return http.build();
    }
}
