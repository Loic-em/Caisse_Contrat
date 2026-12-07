package com.example.backend.security;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Bootstrap désactivé : la création des comptes et de la hiérarchie se fait
 * directement par l'administrateur depuis la gestion de l'équipe.
 */
@Component
public class DemoAccountBootstrap implements ApplicationRunner {

    @Override
    public void run(ApplicationArguments args) {
        // Aucun compte de démonstration n'est injecté au démarrage.
    }
}
