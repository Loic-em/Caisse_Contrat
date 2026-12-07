# Fichier mémoire — Caisse & Contrats de travail

> Ce document est le **fichier mémoire** du projet. À **chaque modification** effectuée sur le projet, il faut enregistrer ici la mémoire de ce qui a été fait (date, ce qui a changé, pourquoi, fichiers touchés). Ainsi, lors de la reprise du travail (« allumage »), on peut facilement reprendre le contexte sans tout réexpliquer.

## Projet

- **Nom** : Logiciel de gestion interne (Caisse et Contrats de travail) — Digin Factory.
- **Dossier** : `C:\Caisse_Contrat`
- **Branche** : `main` (à jour avec `origin/main`).
- **Backend** : Spring Boot (Java 21), port 8081 (profil local H2), Flyway V1..V15.
- **Frontend** : React + Vite, port dev 5173 (proxy `/api` → backend).

## Documents de référence

- `C:\Users\Loice\Documents\Cahier des charges – Logiciel de gestion interne (Caisse et Contrats de travail).pdf` (v1.2, 07/11/2026)
- `C:\Users\Loice\Documents\Specifications_fonctionnelles_gestion_interne.docx` (v0.1, 07/11/2026)
- `frontend/REFERENCE_FONCTIONNELLE.md` (référence fonctionnelle persistante, état au 17/11/2026)
- `DOCUMENTATION_PROJET.md`, `README.md`

## Règle de travail

- Toute modification doit être **consignée dans ce fichier** (section « Journal des modifications ») avec : date, résumé, fichiers touchés, impact.
- Consulter ce fichier en premier lors de la reprise pour retrouver le contexte.

## État actuel (au 17/11/2026)

### Fait
- Parcours de caisse cœur : demande, validation N+1 puis N+2, montant définitif, bon/visas/décaissement, pièces, retours par bon d'entrée, clôture sous conditions.
- Contrats rattachés aux comptes employés non admin ; matrice d'accès appliquée (comptable voit tous et gère ceux de l'équipe sauf le sien ; DG voit tous et gère ceux du comptable/adjoint ; employé voit le sien ; admin aucun accès).
- Fiche contrat avec salaire de base, primes fixes, détail des primes, indemnités et autres avantages.
- Bloc d'informations complémentaires retiré temporairement de la demande de caisse (colonnes/valeurs conservées en base).
- Espace nommé « Justificatifs de dépenses ».
- Dépôt de justificatifs bloqué tant que ClamAV ou la clé de chiffrement n'est pas opérationnel (consultation/contrôle conservés).
- Correction des accents et de l'encodage (UTF-8 backend + frontend, textes restaurés).
- Backend et frontend compilent (Maven `clean compile` OK, Vite build OK).

### Reste à faire
1. Notifications et e-mails (rappels J-2, J-1, jour J, notifications applicatives/e-mail, échecs d'envoi).
2. Module Contrats complet : congés/soldes, avenants/renouvellements/conversions, alertes d'échéance automatiques, avertissements de durée légale.
3. Caisse après mission : extensions de délai, dépassements avec décision, réouverture motivée, blocage nouvelle demande en retard, délégations/suppléances, visa manuscrit.
4. Reporting et journal transversal : filtres/exports PDF-Excel-CSV, journal unifié, panneau Activité.
5. Authentification Microsoft 365 / Entra ID (actuellement locale e-mail/mot de passe).
6. Paramètres métier à configurer (seuils, délais, catégories, etc.).

## Journal des modifications

### 2026-11-19 — Notifications (démarrage)
- **Backend** : entité `Notification`, repository, service et contrôleur `/api/notifications`.
- **Frontend** : `notificationsApi.js` et `NotificationsPage.jsx`.
- **Reste** : rappels J-2, J-1, jour J, envoi d'e-mails, gestion des échecs d'envoi.

### 2026-11-19 — Défilement vers le message d'erreur (Justificatifs de dépenses)
- **Fichier touché** : `frontend/src/features/requests/pages/SupportingDocumentsPage.jsx`.
- **Détail** : ajout d'un `useEffect` qui fait défiler la page vers le message d'erreur après un échec d'acceptation (« Le montant accepté dépasserait le solde restant à régulariser. »). Correction d'une erreur de syntaxe JSX.

### 2026-11-18 — Corrections FR page « Justificatifs de dépenses »
- **Fichier touché** : `frontend/src/features/requests/pages/SupportingDocumentsPage.jsx`.
- **Détail** : correction des accents/mots tronqués et de la ponctuation — statuts `Accepté`/`Rejeté`, « pour rejeter un justificatif », « a été accepté/rejeté », « a été rejeté », « Aucune pièce déposée », « Montant justifié (FCFA) », catégories `Reçu`, `Hébergement`, `Parking et stationnement`, `Fournitures et matériel`, « Choisissez une catégorie », séparateurs `·` dans l'en-tête et le détail des pièces, « Motif de rejet pour » / « Motif obligatoire si rejet ».
- **Vérification** : `npm run build` OK (dist/assets/index-B_az-StN.js).

### 2026-11-18 — Erreur 403 sur « Fixer le montant »
- **Symptôme** : clic sur « Fixer le montant » → « La requête a échoué (HTTP 403). » sans détail.
- **Cause** : `CashRequestService.requireAccountingPermission` (séparation des tâches) renvoie `ResponseStatusException(403)` quand un comptable traite **sa propre demande** ; le message n'était pas transmis au frontend (Spring Boot n'inclut pas le message par défaut → message générique). Par ailleurs le bouton restait affiché pour la demande du demandeur connecté.
- **Fichiers touchés** :
  - `backend/src/main/java/com/example/backend/cash/ApiExceptionHandler.java` : ajout d'un `@ExceptionHandler(ResponseStatusException.class)` qui renvoie `{"message": ex.getReason()}` avec le bon statut → le motif réel est désormais visible côté UI.
  - `frontend/src/features/requests/pages/CashRequestsPage.jsx` : `canReviewAmount` et `canIssueVoucher` incluent désormais `!isRequester` (garde `requesterId !== currentUser.id`), aligné sur les visas Caisse.
- **Vérification** : `mvnw compile -o` OK ; `npm run build` OK (dist/assets/index-m19v50z3.js).

### 2026-11-17 — Correction des accents et de l'encodage
- **Fichiers touchés** :
  - `backend/src/main/resources/application.properties` (ajout `server.servlet.encoding.charset=UTF-8`, `enabled=true`, `force=true`)
  - `frontend/src/features/api/http.js` (`Content-Type: application/json; charset=utf-8`)
  - `frontend/src/features/requests/pages/SupportingDocumentsPage.jsx`
  - `frontend/src/features/requests/pages/CashRequestsPage.jsx`
  - `frontend/src/features/requests/pages/RegularizationPanel.jsx`
  - `frontend/src/features/contracts/ContractsPage.jsx`
- **Détail** : restauration des accents et apostrophes dans les chaînes de texte mangled (« Justificatifs de dépenses », « décaissement », « régularisation », « bénéficiaire », « sécurité », « clé de chiffrement », etc.) ; correction des apostrophes non échappées dans les chaînes JS.
- **Vérification** : backend `mvn clean compile` BUILD SUCCESS ; frontend `npm run build` OK.

### 2026-11-17 — Création du fichier mémoire
- **Fichier** : `memoire.md` (ce document).
- **Détail** : mise en place du fichier mémoire avec règle de consignation des modifications.
- **Backend/frontend arrêtés** à la demande de l'utilisateur.

### 2026-11-17 — Stabilisation bons de caisse (consultation) et contrats (comptes sans contrat)
- **Fichiers touchés** :
  - `frontend/src/features/requests/pages/CashRequestsPage.jsx`
  - `frontend/src/features/contracts/ContractsPage.jsx`
  - `frontend/src/features/contracts/ContractsPage.css`
- **Détail** :
  - **Bons de caisse** : correction des propriétés du bon pour correspondre à l’API (`missionLocation`, `missionStartDate`, `missionEndDate` au lieu de champs corrompus), restauration des libellés/actions/attributs FR (émission, visas, décaissement, aperçu/impression, statuts, messages) ; flux de consultation conservé (`handleViewVoucher` → `getCashVoucher`, vue bons `receipts`/`isVoucherView`, `voucherStatuses`).
  - **Contrats** : correction de textes/statuts/labels de formulaire et filtres, section « Comptes sans contrat » restructurée (classes `contracts-missing-*`, texte d’aide, bouton « Créer le contrat »).
  - **CSS contrats** : ajout de styles `.contracts-missing-*` pour aligner visuellement la création depuis un compte sans contrat sur la liste « Sélectionner un contrat » (`.contracts-list-panel`/`.contract-list-item` : cartes, survol, bouton).
- **Vérification** : `npm run build` OK (frontend). Backend et frontend relancés avec succès en local (`http://127.0.0.1:8081`, `http://127.0.0.1:5173/`, `GET /api/auth/demo-accounts` 200).
- **À vérifier manuellement** : consultation d’un bon émis/existant en navigateur, chargement/rendu de la page contrats et du bloc « Comptes sans contrat ». Documents de référence (PDF/DOCX cahier des charges/spécifications) non encore exploités ; `frontend/src/assets/hero.png` à contrôler si image cassée.

### 2026-11-17 — Correction des fautes d’orthographe/accents restantes (frontend)
- **Fichiers touchés** :
  - `frontend/src/features/contracts/ContractsPage.jsx`
  - `frontend/src/features/requests/pages/CashRequestsPage.jsx`
  - `frontend/src/features/requests/pages/RegularizationPanel.jsx`
  - `frontend/src/features/requests/pages/SupportingDocumentsPage.jsx`
- **Détail** : correction systématique des libellés/messages FR corrompus ou fautifs (accents, apostrophes, accords, ponctuation) — ex. « Période d’essai », « Rémunération de base mensuelle », « Détail des primes », « Indemnités et autres avantages », « Enregistrer/Enregistrement… », « Sélectionnez/Sélectionner », « aujourd’hui », « Non renseignée/Aucune renseignée », « Montant en lettres », « Bénéficiaire », « bon d’entrée/d’origine », « clôture/clôturé », « après », « déposée(s)/déposer », « mission », « Autorisation préalable », « APRÈS MISSION », option « Autre », etc. ; corrections associées (`accept="image/*"`, `acceptedDocumentAmount` dans `RegularizationPanel.jsx`).
- **Vérification** : `npm run build` OK (`dist/assets/index-Be3SOl37.js`, `dist/assets/index-Bx3m4kbs.css`). Recherche des motifs de corruption résiduels dans `src` : aucun résultat. Contrôle visuel navigateur recommandé.

### 2026-11-20 — Correction orthographique (passe 1 : 3 fichiers frontend)
- **Fichiers touchés** :
  - `frontend/src/features/requests/pages/CashRequestsPage.jsx`
  - `frontend/src/features/requests/pages/RegularizationPanel.jsx`
  - `frontend/src/features/requests/pages/SupportingDocumentsPage.jsx`
- **Détail** : restauration des accents et caractères perdus (« été modifiée », « n° », « émis », « ENTRÉE », « libellé », « Catégorie », « retourné », « autorisé », « l’annulation », « l’autorisation », « être », « clôturée », « à apposer », « à traiter », « mise à jour »), points de suspension (`…`) et séparateurs (`·`, `« »`) manquants, statut « À contrôler » mis en majuscule.
- **Corrections de code liées** : `accepté="image/*"` → `accept="image/*"` (CashRequestsPage) ; libellé « 5 Mo maximum » aligné sur la limite réelle de 2 Mo.
- **À vérifier** : symbole de coche du bon (`✓` dans la case sélectionnée, vide sinon, les cases existent déjà en CSS) ; `npm run build` à relancer.
- **Non traités** : `NotificationsPage.jsx` (aucune faute), autres fichiers du projet non fournis.

### 2026-11-20 — Notifications : socle fiabilisé (étape 1 partielle)
- **Backend** (`com.example.backend.notification`) : `Notification` (ajout du getter `createdAt`, absent donc non renvoyé au frontend ; ajout de `dedupKey`), `NotificationRepository` (`existsByDedupKey`, non lues par destinataire), `NotificationService` (`create` avec `relatedRequestId`, `createOnce` anti-doublon pour les rappels, `markAllRead`), `NotificationController` (`POST /api/notifications/read-all`).
- **Migration** : `V17__notifications_dedup.sql` (colonnes `related_request_id`, `dedup_key`, index unique). Renommer si V17 est déjà pris.
- **Frontend** : `notificationsApi.js` (`markAllNotificationsRead`), `NotificationsPage.jsx` (chargement, liste vide, date, « Nouveau », « Tout marquer comme lu », erreurs gérées).
- **Point de sécurité ouvert** : les endpoints prennent `recipientEmail` en paramètre, n'importe quel utilisateur connecté peut lire les notifications d'un autre ou marquer les siennes comme lues. À remplacer par l'utilisateur authentifié côté serveur.
- **Reste** : déclencheurs dans `CashRequestService` (changements de statut), rappels planifiés J-2/J-1/jour J et relance N+2, e-mails avec reprise sur échec. Non compilé ici : `mvn clean compile` et `npm run build` à lancer.

### 2026-11-20 — Impression des bons en portrait (diagnostic, aucun fichier modifié)
- **Constat** : `CashRequestsPage.css` (A4 paysage) et `RegularizationPanel.css` (A5 paysage) déclarent chacun un `@page` global dans `@media print` ; les deux se contredisent et l'imbrication est lue différemment selon les navigateurs.
- **Correction à appliquer par l'utilisateur** : sortir `@page { size: A4 landscape; margin: 10mm; }` de `@media print` dans `CashRequestsPage.css` et supprimer le `@page` de `RegularizationPanel.css`. Si le problème persiste : Safari ignore `size`, ou orientation forcée par la fenêtre d'impression / l'imprimante PDF.
- **Statut** : en attente de confirmation de l'utilisateur.

## Règle de fin de tâche
- À la fin de chaque tâche, Claude met à jour `memoire.md` (entrée datée : fichiers touchés, détail, points ouverts) et présente le fichier mis à jour.

### 2026-11-20 — Demandes et bons de caisse classés par onglets
- **Fichiers touchés** : `frontend/src/features/requests/pages/CashRequestsPage.jsx` ; nouveau `frontend/src/features/requests/pages/CashRequestsTabs.css` (importé par la page).
- **Détail** : onglets de classement avec compteurs, à l'intérieur de chaque espace.
  - Espace **Demandes** : Toutes, Brouillons, En attente de validation (`SOUMISE`, `VALIDEE_N1`), À corriger, Validées (`VALIDEE`, `MONTANT_ARRETE`), Annulées.
  - Espace **Bons de caisse** : Tous, Visas en attente (`BON_EMIS`), Visa refusé, En attente de justificatifs (`DECAISSEE`), En attente de régularisation (`EN_REGULARISATION`), Clôturés (`REGULARISEE`).
  - Un onglet vide affiche « Aucun élément dans cette catégorie. » ; la demande dont un formulaire d'action est ouvert reste visible même si son statut change.
- **Hypothèse à confirmer** : `DECAISSEE` = en attente de justificatifs, `EN_REGULARISATION` = en attente de régularisation (justificatifs déposés, solde à régler).
- **Ouvert** : l'entrée de menu « Bons clôturés » séparée (hors de cet espace) n'a pas été retirée, fichiers de navigation non fournis. Non compilé : `npm run build` à lancer.

### 2026-11-20 — Lecture de `OverviewPage.jsx` (aucun fichier modifié)
- **Constat** : la page d'accueil compte « Dossiers à régulariser » = `EN_REGULARISATION` seulement, avec la description « Missions terminées en attente de justification ». Cela contredit l'hypothèse des onglets des bons (`DECAISSEE` = en attente de justificatifs). Le libellé « Demandes en cours jusqu'au bon émis » est aussi inexact : le compte inclut `DECAISSEE` et `EN_REGULARISATION`.
- **À trancher** : comment un dossier passe de `DECAISSEE` à `EN_REGULARISATION` (automatiquement après la date de fin de mission, ou au premier dépôt de justificatif), pour aligner onglets et page d'accueil. Dépend de `CashRequestService.java`.
- **Toujours attendus** : fichier de la barre latérale, `App.jsx`, `QuickAccessPanel.jsx` (raccourci / menu « Bons clôturés » à intégrer dans l'espace Bons de caisse).

### 2026-11-20 — Erreur Vite « Failed to resolve import ./CashRequestsTabs.css »
- **Cause** : `CashRequestsPage.jsx` a été copié dans le projet sans le nouveau fichier `CashRequestsTabs.css`.
- **Correction** : copier `CashRequestsTabs.css` dans `frontend/src/features/requests/pages/` (à côté de `CashRequestsPage.jsx`), puis relancer `npm run dev`.

### 2026-11-20 — Échec de compilation des tests backend (`CashRequestControllerTests`)
- **Erreur** : `mvn` échoue à `testCompile` : `CashVoucherService.issue` exige désormais `(UUID, String, CashVoucherType, String)` et 6 appels de `CashRequestControllerTests.java` (lignes 157, 169, 178, 194, 215, 273) passent encore `(UUID, String, String)`.
- **Cause** : le paramètre `CashVoucherType` (SORTIE/ENTREE) a été ajouté à `issue` lors de la livraison des bons d'entrée, sans mettre à jour les tests. Sans lien avec les changements du 20/11 (notifications, onglets, orthographe).
- **Correction** : insérer `CashVoucherType.SORTIE` en 3e argument aux 6 appels. Fichier non fourni, non modifié par Claude. `mvn clean compile` passe (seul `testCompile` échoue).

### 2026-11-20 — Correction des tests backend (`CashRequestControllerTests`)
- **Fichier touché** : `backend/src/test/java/com/example/backend/cash/CashRequestControllerTests.java`.
- **Détail** : les 6 appels à `cashVoucherService.issue(...)` reçoivent `CashVoucherType.SORTIE` en 3e argument. Ordre réel des paramètres : `(UUID demande, String motif, CashVoucherType type, String emailÉmetteur)` (le type se place entre le motif et l'e-mail).
- **À vérifier** : `mvn clean test` (non lancé ici). Le fichier `CashVoucherService.java` n'a pas été consulté : le nom `SORTIE` est déduit du test existant (`assertEquals(CashVoucherType.SORTIE, voucher.type())`). Aucun test ne couvre encore l'émission d'un bon d'entrée avec ce paramètre.

### 2026-11-20 — Erreur Vite « Failed to resolve import ./features/requests/pages/ClosedVouchersPage » (App.jsx ligne 6)
- **Constat** : `App.jsx` importe `ClosedVouchersPage`, mais `frontend/src/features/requests/pages/ClosedVouchersPage.jsx` n'existe pas (ni créé par Claude, ni livré). Fichiers présents dans ce dossier côté livraison : `CashRequestsPage.jsx`, `CashRequestsTabs.css`, `RegularizationPanel.jsx`, `SupportingDocumentsPage.jsx`.
- **Décision de conception** : les bons clôturés sont désormais l'onglet « Clôturés » de l'espace Bons de caisse (`CashRequestsPage.jsx`), donc la page séparée n'est plus nécessaire.
- **À faire** : dans `App.jsx`, retirer l'import, la route/le rendu de `ClosedVouchersPage` et l'entrée de menu correspondante. En attente de `App.jsx` et du fichier de la barre latérale.

### 2026-11-20 — Justificatifs de dépenses classés par onglets
- **Fichier touché** : `frontend/src/features/requests/pages/SupportingDocumentsPage.jsx` (réutilise le style de `CashRequestsTabs.css`, même dossier : ce fichier doit être présent).
- **Détail** : onglets avec compteurs, classés selon l'état des justificatifs de chaque dossier : Tous ; En attente de justificatifs (aucune pièce déposée) ; À contrôler (au moins une pièce à contrôler) ; Rejetés à remplacer (pièce rejetée sans remplaçante) ; Contrôlés (pièces toutes traitées, dossier pas encore clôturé) ; Clôturés (`REGULARISEE`). « À contrôler » et « Rejetés à remplacer » peuvent se chevaucher.
- **Choix** : classement par pièces et non par statut `DECAISSEE`/`EN_REGULARISATION`, car la distinction entre ces deux statuts reste à confirmer (voir entrée sur `OverviewPage.jsx`).
- **Comportement** : après un contrôle (accepter/rejeter), le dossier peut changer d'onglet et quitter la liste affichée ; le message de succès reste visible. Non compilé : `npm run build` à lancer.
### 2026-11-21 — Préparation de la migration H2 vers PostgreSQL
- **Fichiers touchés** : `backend/src/main/resources/application.properties`, `backend/src/main/resources/db/migration/V17__notifications_dedup.sql` (restauré depuis `backend/target/classes`), nouveau `backend/src/main/java/com/example/backend/migration/H2ToPostgresMigrator.java`, nouveau `backend/migrate-h2-to-postgres.ps1`, `backend/.env.example`, nouveau `README_MIGRATION_POSTGRESQL.md`, `memoire.md`.
- **Diagnostic de la copie H2 fournie** : ouverture réussie avec H2 2.4.240 ; 16 tables dont `flyway_schema_history` ; 17 migrations Flyway réussies (V1 à V17) ; 270 lignes métier dans 15 tables. Les justificatifs contiennent 6 blobs totalisant environ 1,7 Mo. Les signatures et documents binaires doivent être transférés tels quels.
- **Modifications** : profil par défaut basculé de `local` (H2) à `postgres` ; identifiant PostgreSQL par défaut `postgres` ; profil `local` conservé pour H2 ; V17 restaurée dans les sources car présente dans l'historique H2 et dans les ressources compilées, mais absente du dossier source ; ajout d'un migrateur JDBC qui applique Flyway, refuse les tables métier non vides, copie dans l'ordre des clés étrangères et vérifie les comptes ; ajout d'un script PowerShell avec sauvegarde H2 préalable et demande sécurisée du mot de passe ; ajout d'une documentation de procédure et rappel de conserver `APP_CASH_DOCUMENTS_ENCRYPTION_KEY`.
- **Vérification** : fichier H2 ouvert et tables/lignes recensées ; pilote H2 exact récupéré du JAR du backend ; classe `H2ToPostgresMigrator` compilée avec succès contre les dépendances incluses dans le JAR. Aucune connexion PostgreSQL ni migration réelle exécutée, le serveur PostgreSQL de l'utilisateur n'étant pas accessible dans l'environnement de préparation.
- **À faire sur le PC** : créer la base vide `caisse_contrat` appartenant à `postgres`, vérifier le service sur le port 5432, lancer `backend/migrate-h2-to-postgres.ps1`, renseigner `DATABASE_PASSWORD` dans `backend/.env` sans remplacer les clés de chiffrement existantes, puis démarrer et vérifier l'application. Conserver la base H2 et sa sauvegarde jusqu'à validation complète.


## Journal des modifications — 30/11/2026

### Sécurisation de la gestion des comptes et des notifications (PostgreSQL)
- Suppression de l'inscription publique `POST /api/auth/register` et de son accès anonyme dans Spring Security.
- Retrait de la page `/inscription` et de son lien depuis l'écran de connexion. La création des comptes passe par `/api/accounts`, protégé par le rôle `ADMINISTRATEUR`.
- Suppression des routes API d'approbation/rejet d'inscription. Le circuit N+1 puis N+2 des demandes de caisse reste inchangé. Les anciennes colonnes `approval_status`, `validated_by_id`, `validated_at` et `rejection_reason` sont conservées pour compatibilité avec les données PostgreSQL existantes.
- Ajout du basculement de profil Employé / Validateur dans l'en-tête après connexion, en réutilisant le profil stocké dans la session navigateur.
- Les notifications sont désormais lues à partir de l'identité authentifiée côté serveur. Un utilisateur ne peut plus choisir l'adresse e-mail d'un autre destinataire ni marquer comme lue une notification qui ne lui appartient pas.
- Ajout d'un compteur de notifications non lues dans l'en-tête, actualisé périodiquement, et d'un accès direct à la page Notifications.
- Restriction de l'API Contrats aux profils métier autorisés et interdiction d'accès aux signatures pour l'administrateur.

Fichiers modifiés : `backend/src/main/java/com/example/backend/security/AuthController.java`, `SecurityConfig.java`, `backend/src/main/java/com/example/backend/accounts/AccountController.java`, `backend/src/main/java/com/example/backend/notification/NotificationController.java`, `NotificationService.java`, `frontend/src/App.jsx`, `frontend/src/features/auth/LoginPage.jsx`, `authApi.js`, `frontend/src/features/accounts/AccountsPage.jsx`, `accountsApi.js`, `frontend/src/features/notifications/notificationsApi.js`, `NotificationsPage.jsx`, `frontend/src/components/layout/AppLayout.jsx`, `Topbar.jsx`, `Topbar.css`.

Impact : aucun script SQL ni aucune migration n'a été ajouté ; le schéma PostgreSQL et les comptes existants ne sont pas modifiés. Les changements doivent être compilés et validés sur l'environnement de développement avant déploiement. L'envoi d'e-mails d'activation n'est pas configuré : aucun serveur SMTP ni compte d'envoi n'est fourni dans les fichiers de configuration.

### 2026-11-30 — Reprise de l'archive du 30/11 et améliorations de navigation/profils/comptes
- **Archive de référence** : `Caisse_Contrat (2).zip` (la première archive reçue le même jour est écartée).
- **Fichiers touchés** :
  - `frontend/src/App.jsx`
  - `frontend/src/App.css`
  - `frontend/src/app/navigation.js`
  - `frontend/src/features/validations/ValidationsPage.jsx`
  - `frontend/src/features/accounts/AccountsPage.jsx`
  - `frontend/src/features/accounts/AccountsPage.css`
- **Détail** :
  - Ajout d'un écran de choix Employé / Validateur lorsque `/me` restaure un compte `hasDualProfile=true` sans profil actif connu ; le changement de profil existant reste accessible depuis la barre supérieure.
  - Ajout de l'entrée de navigation « Demandes à valider » et branchement de l'écran `ValidationsPage`.
  - Branchement des écrans existants `DashboardsPage` et `SignaturePage` sur leurs entrées de menu.
  - Correction des destinations de `ValidationsPage` pour ouvrir les vraies routes `demandes` et `bons_caisse`.
  - Remplacement du formulaire de compte intégré à la page par un drawer latéral ; le bouton « Créer un compte » ouvre le formulaire vierge et « Modifier » ouvre le drawer prérempli. Fermeture par bouton, clic sur le fond et touche Échap ; le drawer s'adapte à l'écran mobile.
- **Base de données** : aucune requête SQL ni modification de schéma ; aucune migration ajoutée/modifiée ; PostgreSQL reste la seule base configurée.
- **Vérifications effectuées** : analyse syntaxique TypeScript/JSX des 27 fichiers JSX : 0 erreur. La construction Vite n'a pas pu être exécutée dans l'environnement Linux de travail car l'archive contient les dépendances natives Windows de Rolldown ; `npm ci` n'a pas terminé dans le délai disponible. Les tests Maven n'ont pas pu être exécutés car Maven n'est pas installé ici et le wrapper n'a pas pu télécharger sa distribution (réseau indisponible). Les builds devront être confirmés sur le poste Windows de développement.
- **Points encore ouverts avant de déclarer le projet terminé** :
  - Vérifier sur la base PostgreSQL réelle que chaque compte N+1/N+2 a bien au moins un collaborateur qui le référence comme `managerN1` ou `managerN2` ; c'est cette relation que `AccountService.hasDualProfile` utilise pour afficher le choix des deux profils.
  - Le profil actif est actuellement conservé côté navigateur (`sessionStorage`) et ne constitue pas encore une autorisation indépendante côté serveur. Les actions métiers continuent à vérifier les liens hiérarchiques et les rôles ; une validation serveur du mode actif reste à concevoir/tester avant mise en production.
  - Les entrées « Journal des actions », « Journal des comptes », « Échéances et renouvellements », « Congés et ancienneté », « Délégations et suppléances » et « Paramètres métier » pointent encore vers des pages d'attente ou des modules non finalisés. Le reporting actuel n'intègre pas encore le net des retours de fonds, l'origine des fonds et les justificatifs acceptés.
  - Les rappels planifiés, e-mails, suppléances, congés, renouvellements, exports complets, sauvegardes/restauration et recette de bout en bout doivent être audités/complétés selon le cahier des charges v1.2.

### 2026-11-30 — Barre de notifications sous forme d'icône avec panneau déroulant
- **Fichiers touchés** : `frontend/src/components/layout/Topbar.jsx`, `frontend/src/components/layout/Topbar.css`, `memoire.md`, `AUDIT_FINALISATION.md`.
- **Détail** : remplacement du bouton texte « Notifications » par une icône de cloche seule dans la barre supérieure. Le compteur des notifications non lues apparaît en pastille rouge avec chiffres blancs ; au-delà de 99, l'affichage est limité à « 99+ ». Un clic ouvre un panneau avec les huit notifications les plus récentes, leur état, leur date, l'action « Tout marquer comme lu » et un lien vers la page complète. Le panneau se ferme par clic extérieur ou touche Échap. Le clic sur une notification la marque comme lue et ouvre la demande associée lorsqu'un identifiant est fourni.
- **Sécurité et données** : réutilisation des endpoints de notifications existants, qui déduisent le destinataire de la session authentifiée. Aucune modification backend, SQL, migration ou donnée PostgreSQL.
- **Vérifications** : lecture et contrôle manuel des contrats API et des champs JSON utilisés ; build Vite non exécuté, car `npm ci` a expiré et `vite` n'est pas disponible dans l'environnement de préparation. Tests Maven non exécutés (distribution Maven indisponible ici). À vérifier sur le poste Windows avec `npm ci` puis `npm run build`.


### 2026-11-30 — Contrôle serveur des profils et régularisation le jour de fin
- **Fichiers touchés** : `backend/src/main/java/com/example/backend/accounts/AccountResponse.java`, `backend/src/main/java/com/example/backend/security/AuthController.java`, nouveau `backend/src/main/java/com/example/backend/security/ActiveProfileFilter.java`, `backend/src/main/java/com/example/backend/security/SecurityConfig.java`, `backend/src/main/java/com/example/backend/cash/CashRequestRepository.java`, `CashRequestService.java`, `CashRequest.java`, `CashRegularizationScheduler.java`, `frontend/src/features/auth/authApi.js`, `frontend/src/features/auth/LoginPage.jsx`, `frontend/src/App.jsx`, `AUDIT_FINALISATION.md`, nouveau `GUIDE_VALIDATION_WINDOWS.md`.
- **Double profil** : ajout de `POST /api/auth/profile` qui valide l'éligibilité réelle du compte et stocke `employee` ou `validator` dans la session serveur. `/api/auth/me` restitue ce profil serveur ; le frontend ne considère plus `sessionStorage` comme source d'autorité. Un filtre Spring Security bloque, pour les comptes double profil, les créations/modifications/soumissions/annulations en profil Validateur et les approbations/rejets en profil Employé. Un nouveau login efface le profil de la session précédente.
- **Régularisation** : le dépôt des dossiers à régulariser inclut maintenant `endDate <= aujourd'hui`, la transition métier accepte la date de fin du jour, et le planificateur tourne toutes les cinq minutes (ainsi qu'au démarrage) pour prendre en charge les dossiers décaissés le jour même.
- **Base de données** : aucun SQL, aucune migration, aucune modification de schéma ou de données PostgreSQL.
- **Vérification** : revue statique des modifications effectuée. `npm ci --no-audit --no-fund` a expiré après 120 secondes ; Vite n'est pas présent et le build frontend n'a pas pu être exécuté. Maven n'est pas installé et le wrapper ne peut pas télécharger sa distribution ; les tests backend n'ont pas pu être exécutés. Aucun accès à la base PostgreSQL réelle.
- **À faire impérativement** : exécuter `npm ci` / `npm run build` et `mvn clean test` sous Windows ; suivre `GUIDE_VALIDATION_WINDOWS.md` pour tester le double profil et la régularisation avec des dossiers de recette. Les modules RH, délégations, journaux, paramètres, e-mails/rappels, reporting complet et sauvegarde/restauration restent à finaliser et/ou à faire valider selon les règles métier.


### 2026-12-01 — Correction des menus par profil, journal et tableau de bord

- **Frontend** :
  - Navigation rendue dépendante du profil actif (Employé / Validateur) pour les comptes à double profil.
  - L'onglet « Demandes à valider » n'apparaît qu'en profil Validateur.
  - L'onglet « Justificatifs de dépenses » n'apparaît qu'en profil Employé.
  - Amélioration des libellés du journal des actions.
- **Backend** : inchangé pour cette correction.
- **Vérification** : `npm run build` OK ; `mvn test` OK.

### 2026-12-01 — Finalisation : régularisation inclusive, notifications, alertes contrats, journal

- **Backend** :
  - `CashRequestService.regularizeExpiredRequests` utilise désormais `findAllByStatusAndEndDateLessThanEqual`, incluant les missions dont la date de fin est aujourd'hui.
  - Ajout de déclencheurs de notifications applicatives lors de la soumission, des validations N+1/N+2, des rejets, de la fixation du montant définitif.
  - Ajout de `ContractAlertScheduler` : alerte un mois avant l'échéance des CDD/stages, répétée tous les deux jours jusqu'à décision, vers le comptable, l'adjoint, le DG et le responsable direct.
  - Ajout du module `journal` (`JournalController`, `JournalService`, `JournalEntryResponse`) et des méthodes de repository pour lister les événements de caisse et de contrats.
  - Ajout des getters manquants sur `CashRequestEvent` et `ContractEvent`.
- **Frontend** :
  - Ajout de `JournalPage` et `journalApi`, branchement dans `App.jsx`.
- **Tests** :
  - `CashRegularizationTests` adapté à la logique inclusive.
  - `mvn test` : 33 tests OK.
  - `npm run build` : OK.
- **Base de données** : aucune modification de schéma ni de données.
- **Reste à valider** : e-mails SMTP non configurés ; modules RH complets (congés, ancienneté) et paramètres métier restent à compléter selon les règles validées par la direction.

### 2026-11-30 — Connexion obligatoire à chaque ouverture et redirection des responsables
- **Fichiers touchés** : `frontend/src/App.jsx`, `frontend/src/app/navigation.js`, `memoire.md`, `AUDIT_FINALISATION.md`.
- **Connexion** : suppression de la restauration automatique via `GET /api/auth/me` au démarrage. À chaque ouverture de l'application, le frontend efface le profil mémorisé et appelle la déconnexion serveur (`POST /api/auth/logout`) avant d'afficher la page de connexion. L'échec de déconnexion (cas normal lorsqu'aucune session n'existe) ne bloque pas l'affichage du formulaire.
- **Double profil** : le sélecteur global qui pouvait apparaître sur une session restaurée a été retiré. Le choix Employé / Validateur reste présenté par `LoginPage` uniquement après réponse positive de `POST /api/auth/login`, donc après vérification des identifiants. Après sélection, Employé est redirigé vers `/overview` et Validateur vers `/validations`. La bascule depuis la barre supérieure utilise les mêmes destinations.
- **Navigation** : déclaration explicite de `/overview` dans `overviewPage` pour fiabiliser la destination d'accueil et les redirections.
- **Base de données** : aucun changement PostgreSQL, SQL, migration, compte ou donnée métier.
- **Vérification** : revue statique des routes et du flux d'authentification. `npm ci --no-audit --no-fund` a expiré après 120 secondes ; `npm run build` ne peut pas s'exécuter car Vite n'est pas installé dans l'environnement de préparation. Les scénarios de connexion et la cause exacte du 404 doivent être confirmés sur le poste Windows avec les comptes N+1/N+2 ; aucune réponse HTTP de leur session réelle n'est disponible ici.


---

## État courant — 02/12/2026 — Circuit de validation des demandes de caisse

La règle de validation séquentielle est maintenant implémentée dans le code source de cette livraison :

1. Demandeur standard : N+1 → N+2 → Comptable ou Adjoint → fixation du montant → bon de caisse → visas.
2. Demandeur N+1 : N+2 → Comptable ou Adjoint → fixation du montant → bon de caisse → visas, avec le demandeur N+1 comme bénéficiaire final.
3. Demandeur N+2 : Comptable ou Adjoint → fixation du montant → bon de caisse → visas, avec le demandeur N+2 comme bénéficiaire final.
4. Demandeur Comptable : avis du DG → montant définitif automatiquement égal au montant estimé → génération automatique du bon de caisse → visas du bon, dont le visa bénéficiaire du Comptable demandeur.

Les validations sont protégées côté backend par le statut courant et l'identité de l'intervenant attendu. Le Comptable et l'Adjoint comptable peuvent assurer l'étape comptable. Les tests correspondants ont été ajoutés, mais restent à exécuter sur l'environnement Windows du projet.

**Environnement de référence inchangé : PostgreSQL uniquement, sans H2 et sans Flyway.** Aucune opération n'a été réalisée sur la base PostgreSQL réelle. L'historique antérieur de ce fichier est conservé ; les références H2/Flyway plus anciennes sont historiques et ne décrivent pas l'état courant.
