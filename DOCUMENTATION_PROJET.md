# Documentation du projet « Caisse Contrat »

## 1. Qu'est-ce que ce projet ?

**Caisse Contrat** est une application web interne pour **Digin Factory**. Elle sert à gérer :

> Ce dépôt contient une application web React/Spring Boot, pas un projet Android natif : il ne produit donc pas directement de fichier APK.

- les **comptes utilisateurs** (équipe, rôles, hiérarchie N+1/N+2),
- les **demandes de caisse** (missions avec estimation de frais, validation hiérarchique, arrêt du montant par la comptabilité),
- les **bons de caisse** (numérotés, avec montant en lettres, visas personnels, décaissement),
- les **justificatifs** de mission (dépôt, contrôle comptable, chiffrement),
- la **régularisation** des fonds décaissés (bons d'entrée, retours, clôture),
- les **contrats de travail** (brouillon, dépôt du PDF signé, versions, historique).

L'application est composée de deux parties :

| Partie | Technologie | Rôle |
|---|---|---|
| **Backend** | Java 21 + Spring Boot 4.1 | API REST, règles métier, base de données, sécurité |
| **Frontend** | React 19 + Vite 8 | Interface utilisateur (pages, formulaires, affichage) |

Le backend répond sur `http://localhost:8081`, le frontend sur `http://localhost:5173`.

---

## 2. Architecture générale (image mentale)

```
[Navigateur]  <->  [Frontend React]  <->  [Backend Spring Boot]  <->  [PostgreSQL]
```

- Le frontend n'a **pas** de logique métier critique : il appelle l'API.
- Le backend est la **source de vérité** : il valide tout, calcule les statuts, enregistre l'historique.
- La base de données est créée/mise à jour automatiquement par **Flyway** (scripts SQL versionnés).

---

## 3. BACKEND

Dossier : `backend/src/main/java/com/example/backend/`

### 3.1 Point d'entrée et configuration globale

| Fichier | Rôle | Spécialité |
|---|---|---|
| `BackendApplication.java` | Démarre l'application Spring Boot | Point d'entrée unique (`main`). Lance tout le reste. |
| `CorsConfig.java` | Autorise le frontend à appeler l'API | Autorise uniquement `localhost:5173`, avec cookies (session) et jeton CSRF. |

Configuration (`resources/`) :

| Fichier | Rôle |
|---|---|
| `application.properties` | Import optionnel de `.env`, port `8081` (modifiable par `SERVER_PORT`), connexion PostgreSQL par variables d'environnement, Flyway activé, Hibernate en `validate`. Paramètres : rejet min., ClamAV, clés de chiffrement contrats/justificatifs. |

### 3.2 Comptes utilisateurs (`accounts/`)

Gère la création, la modification, l'activation/désactivation et la hiérarchie des comptes.

| Fichier | Rôle | Spécialité |
|---|---|---|
| `AccountRole.java` | Énumération des rôles | `COMPTABLE`, `ADJOINT_COMPTABLE`, `DIRECTEUR_GENERAL`, `ADMINISTRATEUR`. Un compte sans rôle est traité comme utilisateur standard. |
| `AccountStatus.java` | Énumération des statuts | `ACTIVE`, `DISABLED`, `ARCHIVED`, `PENDING` et `REJECTED`. Les comptes nouvellement créés attendent l'activation par invitation ; l'archivage est réversible. |
| `UserAccount.java` | Entité JPA d'un compte | Contient identité, e-mail, service, poste, rôle, mot de passe haché, supérieur N+1/N+2, statut, dates, version. Valide les champs obligatoires et gère activation/désactivation. |
| `UserAccountRepository.java` | Accès base pour les comptes | Requêtes Spring Data : existence par identifiant/e-mail/rôle, recherche par e-mail/identifiant et séquence globale des matricules. |
| `EmployeeIdentifierGenerator.java` | Génération des matricules | Réserve un numéro global et construit `DIGIN` + 3 chiffres + code département. |
| `EmployeePhoto.java` / `EmployeePhotoService.java` | Photo du dossier employé | Vérifie et conserve séparément les photos JPEG/PNG (3 Mo maximum) au lieu de charger les fichiers dans l'annuaire. |
| `AccountActivationToken.java` / `AccountActivationService.java` | Invitation et activation | Jeton aléatoire à usage unique, empreinte SHA-256 en base, expiration après 24 h ; le mot de passe est choisi sur le site et n'est jamais envoyé par e-mail. |
| `AccountRequest.java` | Objet de transfert pour créer/modifier un compte | Record simple contenant tous les champs d'un compte. |
| `AccountPayload.java` | Corps JSON reçu par l'API | Valide notamment le domaine `@diginfactory.com`, l'identité, le service et la taille de la photo. |
| `AccountResponse.java` | Réponse JSON d'un compte | Masque le mot de passe ; inclut les noms des supérieurs. |
| `EmployeeDirectoryEntry.java` | Ligne de l'annuaire | Retourne les informations employé, date de création, présence de photo et type de contrat le plus récent, sans révéler les clauses du contrat. |
| `AccountNotFoundException.java` | Exception « compte introuvable » | Transformée en HTTP 404 par le gestionnaire d'erreurs. |
| `AccountService.java` | Logique métier des comptes | Création en attente d'activation, modification, suspension, archivage réversible et réactivation. Vérifie les doublons et la cohérence de la hiérarchie (N+2 doit être le N+1 du N+1 ; DG n'a pas de supérieur). |
| `AccountController.java` | Endpoints REST `/api/accounts` | Annuaire pour l'administration et la comptabilité ; création, modification et archivage réservés à l'administrateur. Une modification d'e-mail sur un compte en attente renvoie une nouvelle invitation. |

### 3.3 Sécurité (`security/`)

| Fichier | Rôle | Spécialité |
|---|---|---|
| `SecurityConfig.java` | Configuration Spring Security | BCrypt pour les mots de passe, session HTTP, CSRF par cookie, règles d'accès par rôle, réponses 401/403 en JSON, déconnexion. |
| `AccountActivationController.java` | Activation publique | Accepte un jeton d'invitation et le mot de passe choisi ; les autres opérations de compte restent authentifiées et autorisées par rôle. |
| `AccountUserDetailsService.java` | Chargement de l'utilisateur pour l'authentification | Recherche par e-mail ; désactive le compte si inactif ou sans mot de passe. |
| `AuthController.java` | Endpoints d'authentification | Connexion, utilisateur courant, déconnexion, réauthentification (pour visas), gestion de la signature PNG. La création de comptes n'est pas publique. |
| `InitialAdministratorBootstrap.java` | Crée ou restaure l'administrateur initial | Utilise `APP_BOOTSTRAP_ADMIN_EMAIL` et `APP_BOOTSTRAP_ADMIN_PASSWORD` depuis l'environnement ; aucun mot de passe par défaut n'est embarqué. |
| `DemoAccountBootstrap.java` | Gère les comptes de démonstration | Désactivés par défaut ; à réserver à un environnement de test configuré. |
| `DemoAccountsController.java` | Liste les comptes de démonstration | Disponible uniquement si les comptes de démonstration sont activés. |
| `UserSignature.java` | Entité de la signature PNG d'un utilisateur | Stocke les octets PNG et la date de mise à jour. |
| `UserSignatureRepository.java` | Accès base pour les signatures | CRUD simple par identifiant utilisateur. |

Le journal d'activité (`journal/`) rassemble les événements métier et les visites de pages ; sa consultation est limitée au rôle administrateur, côté interface comme côté API.

### 3.4 Caisse (`cash/`)

Cœur métier : demandes, bons, visas, décaissement, justificatifs, régularisation.

#### Énumérations

| Fichier | Valeurs | Sens |
|---|---|---|
| `CashRequestStatus.java` | `DRAFT`, `SOUMISE`, `VALIDEE_N1`, `VALIDEE`, `A_CORRIGER`, `MONTANT_ARRETE`, `BON_EMIS`, `VISA_REFUSE`, `DECAISSEE`, `EN_REGULARISATION`, `REGULARISEE`, `ANNULEE` | Étapes du circuit d'une demande. |
| `CashFundOrigin.java` | `BNI`, `NSIA`, `BRIDGE_BANK`, `BGDI`, `BICICI`, `DG` | Origine des fonds décaissés. |
| `CashVoucherType.java` | `SORTIE`, `ENTREE` | Type de bon (seul `SORTIE` est utilisé pour l'émission initiale). |
| `CashVoucherStatus.java` | `EMIS`, `DECAISSE` | État d'un bon. |
| `CashVoucherVisaType.java` | `DIRECTION`, `CAISSE`, `BENEFICIAIRE` | Les trois visas obligatoires. |
| `SupportingDocumentStatus.java` | `A_CONTROLER`, `ACCEPTE`, `REJETE` | État d'un justificatif. |

#### Entités

| Fichier | Rôle | Spécialité |
|---|---|---|
| `CashRequest.java` | Demande de caisse | Contient mission, montants, statut, validateurs, dates de décision. Implémente les transitions d'état (soumission, validation N1/N2, rejet, annulation, arrêt du montant, émission de bon, décaissement, régularisation) avec vérification du statut courant. |
| `CashRequestEvent.java` | Événement d'historique | Trace chaque action (acteur, statut avant/après, motif, date). L'acteur peut être nul pour les actions automatiques (régularisation). |
| `CashRequestEventRepository.java` | Accès base aux événements | Recherche par demande, triée par date décroissante. |
| `CashRequestRepository.java` | Accès base aux demandes | Toutes triées par date ; visibles pour un utilisateur (demandeur ou validateur). |
| `CashVoucher.java` | Bon de caisse | Numéro, type, demande liée, bénéficiaire, montant, montant en lettres, motif, catégorie, statut, émetteur, visas, décaissement (date + origine). |
| `CashVoucherVisa.java` | Visa apposé sur un bon | Type, signataire, date, réauthentification, copie de la signature PNG. Contraintes d'unicité : un visa par type et par signataire. |
| `CashVoucherVisaRepository.java` | Accès base aux visas | Recherche par bon, existence par type/signataire. |
| `CashVoucherSequence.java` | Séquence des numéros de bons | Incrémente le prochain numéro et réserve l'actuel ; initialisable. |
| `CashVoucherSequenceRepository.java` | Accès base à la séquence | Verrou pessimiste pour éviter les doublons de numéros. |
| `CashEntryVoucher.java` | Bon d'entrée (retour de fonds) | Numéro `E-xxxxxx`, demande liée, bon source, bénéficiaire, montant, montant en lettres, motif, date de retour, émetteur, autorisation éventuelle, date d'émission, solde avant/après, origine des fonds. |
| `CashEntryVoucherVisa.java` | Visa apposé sur un bon d'entrée | Type, signataire, date, réauthentification, copie de la signature PNG. |
| `CashEntryVoucherVisaRepository.java` | Accès base aux visas de bon d'entrée | Recherche/existence par bon et type/signataire. |
| `CashEntryVoucherRepository.java` | Accès base aux bons d'entrée | Recherche par demande, verrouillage, sommes. |
| `CashReturnAuthorization.java` | Autorisation de retour par le DG | Montant autorisé, motif, auteur, date, consommation. |
| `CashReturnAuthorizationRepository.java` | Accès base aux autorisations | Recherche par demande, verrouillage par id/demande. |
| `CashRegularizationScheduler.java` | Démarrage de la régularisation des missions | À la fin de la mission, passe la demande décaissée en régularisation ; rattrape aussi les échéances manquées à l’arrêt du serveur et trace l’action système. |
| `SupportingDocument.java` | Justificatif de caisse | Métadonnées (type, montant, date), contenu chiffré AES-GCM, statut, remplacement, auteur, dates. |
| `SupportingDocumentRepository.java` | Accès base aux justificatifs | Recherche par demande, sommes par statut. |
| `SupportingDocumentService.java` | Dépôt et contrôle des justificatifs | Vérifie les droits, analyse ClamAV, chiffre les pièces en AES-GCM, conserve les rejets/remplacements et trace les événements. |
| `SupportingDocumentEncryptionMigration.java` | Migration de stockage des justificatifs | Chiffre par lots les fichiers historiques non chiffrés au démarrage ; exige la clé de chiffrement si des pièces restent à migrer. |
| `SupportingDocumentCrypto.java` | Chiffrement des pièces de caisse | Utilise une clé AES de 32 octets définie par `APP_CASH_DOCUMENTS_ENCRYPTION_KEY`. |
| `AntivirusScanner.java` / `ClamAvScanner.java` | Analyse antivirus | Vérifie la disponibilité ClamAV (`PING`) et analyse les fichiers (`INSTREAM`). |

#### Payloads et réponses

| Fichier | Rôle |
|---|---|
| `CashRequestPayload.java` | Corps JSON d'une demande (mission, dates, catégorie, montant, pièce jointe). |
| `CashRequestReasonPayload.java` | Corps JSON contenant un motif (rejet/annulation). |
| `CashRequestAccountingPayload.java` | Corps JSON pour l'arrêt du montant (montant définitif + motif). |
| `CashDisbursementPayload.java` | Corps JSON pour le décaissement (date + origine). |
| `CashVoucherPayload.java` | Corps JSON pour l'émission d'un bon (motif). |
| `CashVoucherVisaPayload.java` | Corps JSON pour un visa (type). |
| `CashEntryVoucherPayload.java` | Corps JSON pour un bon d'entrée (montant, motif, date, origine, autorisation). |
| `CashReturnAuthorizationPayload.java` | Corps JSON pour une autorisation de retour (montant + motif). |
| `CashRequestResponse.java` | Réponse JSON d'une demande. |
| `CashVoucherResponse.java` | Réponse JSON d'un bon (inclut la liste des visas avec signatures en base64). |
| `CashEntryVoucherResponse.java` | Réponse JSON d'un bon d'entrée. |
| `CashReturnAuthorizationResponse.java` | Réponse JSON d'une autorisation de retour. |
| `CashRegularizationResponse.java` | Réponse JSON du résumé de régularisation (montants, solde, listes). |
| `SupportingDocumentResponse.java` | Réponse JSON d'un justificatif. |

#### Services et contrôleur

| Fichier | Rôle | Spécialité |
|---|---|---|
| `CashRequestService.java` | Logique métier des demandes | Création/modification, soumission, validation N1/N2, rejet (motif minimum), annulation, arrêt du montant (comptabilité), visibilité selon le rôle, enregistrement des événements. |
| `CashVoucherService.java` | Logique métier des bons | Émission numérotée, signature (visa) avec vérification de permissions et de réauthentification, décaissement. Vérifie que les 3 visas distincts sont présents. |
| `CashReturnService.java` | Logique métier de la régularisation | Résumé, autorisation de retour par le DG, émission de bons d'entrée, signature de leurs visas, contrôle d'acceptation de justificatifs, clôture de régularisation. |
| `CashRequestController.java` | Endpoints REST `/api/cash-requests` | Expose toutes les actions : liste, détail, création, modification, soumission, validation, rejet, annulation, arrêt du montant, bon, visa, décaissement, régularisation, bons d'entrée, autorisations, clôture. |
| `SupportingDocumentController.java` | Endpoints REST `/api/cash-requests/{id}/supporting-documents` | Liste, dépôt (multipart), contrôle (acceptation/rejet), téléchargement. |
| `SupportingDocumentAvailabilityController.java` | Endpoint `/api/supporting-documents/availability` | Indique si le dépôt est activé (ClamAV opérationnel + clé configurée). |
| `FrenchAmountInWords.java` | Convertit un montant en lettres | Génère le montant en français avec « francs CFA » (jusqu'à 999 milliards). |
| `ApiExceptionHandler.java` | Gestionnaire d'erreurs REST | Transforme les exceptions de validation/métier en réponses JSON lisibles. |
| `CashRequestNotFoundException.java` | Exception « demande introuvable » | Transformée en HTTP 404. |

### 3.5 Contrats de travail (`contracts/`)

| Fichier | Rôle | Spécialité |
|---|---|---|
| `ContractStatus.java` | Statut d'un contrat | `BROUILLON`, `ACTIF`. |
| `ContractType.java` | Type de contrat | `STAGE`, `CDD`, `CDI`. |
| `EmploymentContract.java` | Entité contrat | Employé, type, dates, poste, service, responsable, statut, version et date d'archivage non destructif. |
| `ContractDocument.java` | Document PDF signé | Version, contenu chiffré AES-GCM, métadonnées, dates. |
| `ContractDocumentCrypto.java` | Chiffrement des PDF de contrat | Utilise `APP_CONTRACTS_ENCRYPTION_KEY`. |
| `ContractDocumentAvailability.java` | Disponibilité du dépôt | Indique si ClamAV et la clé sont opérationnels. |
| `ContractEvent.java` / `ContractEventRepository.java` | Historique du contrat | Consultations, modifications, dépôts. |
| `ContractPayload.java` | Corps JSON d'un contrat | Validation des champs. |
| `ContractResponse.java` | Réponse JSON d'un contrat | |
| `ContractDocumentResponse.java` | Réponse JSON d'un document | |
| `ContractEmployeeResponse.java` | Réponse JSON d'un employé | |
| `ContractService.java` | Logique métier | Le comptable crée, modifie et archive les contrats ; un employé consulte son propre contrat ; l'administrateur n'a pas accès aux contrats. Les PDF sont analysés par ClamAV et chiffrés. |
| `ContractController.java` | Endpoints REST `/api/contracts` | Liste selon le rôle, création, modification, archivage, documents, dépôt, téléchargement, historique, disponibilité. |

### 3.6 Base de données (`resources/db/migration/`)

Scripts Flyway exécutés au démarrage, dans l'ordre :

| Script | Contenu |
|---|---|
| `V1__create_user_accounts.sql` | Table `user_accounts` (comptes, rôles, hiérarchie). |
| `V2__create_cash_requests.sql` | Table `cash_requests` (demandes de base). |
| `V3__add_account_password_hash.sql` | Ajout du mot de passe haché aux comptes. |
| `V4__add_cash_request_workflow.sql` | Ajout des colonnes de workflow, table `cash_request_events`. |
| `V5__create_cash_vouchers.sql` | Tables des séquences et des bons de caisse. |
| `V6__add_voucher_visas_and_disbursement.sql` | Tables `user_signatures` et `cash_voucher_visas`, colonnes de décaissement. |
| `V7__add_cash_supporting_documents.sql` | Métadonnées et contenu des justificatifs de caisse. |
| `V8__create_employment_contracts.sql` | Contrats de travail, documents et historique. |
| `V9__encrypt_cash_supporting_documents.sql` | Marque les justificatifs historiques à chiffrer. |
| `V10__record_automatic_cash_regularization.sql` | Rend l'acteur nullable sur les événements (actions automatiques). |
| `V11__add_cash_entry_vouchers_and_return_authorizations.sql` | Tables `cash_return_authorizations` et `cash_entry_vouchers`. |
| `V12__add_cash_entry_voucher_fund_origin_and_visas.sql` | Origine des fonds sur les bons d'entrée et table `cash_entry_voucher_visas`. |
| `V13` à `V15` | Détails de mission et rémunération des contrats. |
| `V16__create_notifications.sql` et `V17__notifications_dedup.sql` | Notifications et index de déduplication. |
| `V18__account_registration_approval.sql` | Colonnes d'état et de décision conservées pour compatibilité avec les anciens comptes ; aucun nouveau parcours public d'inscription ne les utilise. |
| `V19__remove_demo_accounts.sql` | Désactive les comptes de démonstration sans effacer leurs relations ou historiques. |
| `V20__restore_admin_account.sql` | Aucune suppression de compte ; la création d'un administrateur est assurée par le bootstrap avec des secrets hors dépôt. |
| `V21__drop_cash_requests_estimated_amount.sql` | Retire l'ancienne colonne de montant estimé si elle existe. |
| `V22__normalize_account_status_and_timestamps.sql` | Remplace l'ancien statut `APPROVED` par `ACTIVE` et aligne les dates PostgreSQL sur Java `Instant`. |
| `V23__employee_directory_and_activation.sql` | Ajoute la séquence de matricules, l'archivage non destructif, les photos, les jetons d'activation et les événements d'audit d'application. |

**Important :** ne modifiez pas une migration Flyway déjà appliquée. En cas de checksum différent, Flyway bloque le démarrage ; restaurez d'abord le fichier historique exact ou ajoutez une migration ultérieure. `flyway repair` ne doit être envisagé qu'après sauvegarde et vérification de la base. Les bases historiques sans table Flyway sont baselinées en V15.

**État historique de la base principale au 3 décembre 2026 :** une sauvegarde locale avait été créée et relue par `pg_restore`. La base était en V21 ; les checksums V19 et V20 différaient des fichiers actuels et V22 n'était pas appliquée. Une ancienne version historique de V20 avait supprimé des comptes non administrateurs. Cette situation a été réconciliée le 6 décembre ; voir l'état actuel ci-dessous. La sauvegarde prise avant la réconciliation ne peut pas restaurer des données éventuellement supprimées avant sa création.

Le 4 décembre 2026, la suite Maven a été exécutée avec la configuration de test pointant explicitement vers `caisse_contrat_test`. Flyway y a validé V1–V23 et appliqué V23 ; Hibernate a validé le schéma et les 43 tests backend ont réussi. Cette opération n'a pas utilisé `caisse_contrat`. La base principale était encore en V21 à cette date ; elle a été mise à niveau le 6 décembre.

Le script `backend/migrate-h2-to-postgres.ps1` ne peut pas migrer une base dans cet état : la classe `H2ToPostgresMigrator` qu'il invoque est absente du dépôt. Le script s'arrête maintenant avant de créer une sauvegarde ou de toucher aux bases. Ne l'utilisez pas avant de restaurer et tester cet outil de migration.

---

### Connexion aux bases locales et réconciliation Flyway

`caisse_contrat` et `caisse_contrat_test` sont deux bases indépendantes sur la même instance PostgreSQL locale (`localhost`, port `5432`). `caisse_contrat` est la base principale de développement et la candidate à la production ; la production peut toutefois utiliser une autre instance et un autre nom de base, selon `DATABASE_URL`. `caisse_contrat_test` sert aux tests automatisés et aux essais synthétiques. Les écritures dans l'une ne sont pas copiées vers l'autre.

**Dans pgAdmin :**

1. Connectez-vous au serveur PostgreSQL avec l'hôte `localhost`, le port `5432`, la base de maintenance `postgres` et le nom d'utilisateur/mot de passe configurés lors de l'installation PostgreSQL.
2. Développez **Databases**. Ouvrez séparément `caisse_contrat` ou `caisse_contrat_test`, puis **Schemas → public → Tables**. Actualisez l'arborescence si nécessaire.
3. Ouvrez le Query Tool depuis la base souhaitée et vérifiez toujours sa cible avant une requête :

```sql
SELECT current_database(), current_schema();
```

**En ligne de commande**, `psql` demande le mot de passe PostgreSQL sans qu'il soit écrit dans la commande :

```powershell
psql -h localhost -p 5432 -U postgres -d caisse_contrat
psql -h localhost -p 5432 -U postgres -d caisse_contrat_test
```

Le backend utilise `caisse_contrat` par défaut (`backend/src/main/resources/application.properties`). Les tests Maven imposent `caisse_contrat_test` via `backend/src/test/resources/application.properties`. Pour lancer volontairement le backend sur la base de test, configurer `DATABASE_URL=jdbc:postgresql://localhost:5432/caisse_contrat_test`, ainsi que les identifiants PostgreSQL correspondants. Ne jamais supposer la cible : vérifier l'URL effective et la base courante avant un démarrage ou une migration.

Les requêtes suivantes sont des vérifications en lecture seule ; les exécuter dans le Query Tool ouvert sur `caisse_contrat` :

```sql
SELECT current_database(), current_schema();

SELECT version, description, checksum, success, installed_on
FROM public.flyway_schema_history
WHERE version IN ('19', '20', '21', '22', '23')
ORDER BY installed_rank;

SELECT approval_status, active, COUNT(*)
FROM public.user_accounts
GROUP BY approval_status, active
ORDER BY approval_status, active;

SELECT table_name, column_name, data_type, character_maximum_length
FROM information_schema.columns
WHERE table_schema = 'public'
  AND ((table_name = 'user_accounts' AND column_name IN ('approval_status', 'validated_at'))
    OR (table_name = 'notifications' AND column_name = 'created_at'))
ORDER BY table_name, column_name;
```

**État et résolution Flyway pour `caisse_contrat` :**

- **État actuel vérifié le 6 décembre 2026 : V23.** La base principale a été sauvegardée dans `C:\sauvegardes\caisse_contrat_20261206_092110.dump`, puis cette archive a été restaurée dans une base isolée. L'essai isolé a confirmé 13 comptes et 6 demandes avant et après l'opération, avec les états des comptes inchangés.
- Sur la restauration isolée, Flyway `repair` a réaligné les checksums V19/V20 sur les fichiers actuels, puis `migrate` a appliqué V22 et V23. Ces migrations historiques n'ont pas été rejouées ; aucune donnée n'a été supprimée lors de la réconciliation.
- La même réconciliation a ensuite été appliquée à `caisse_contrat`. Flyway a validé les 23 migrations, appliqué V22 et V23, et Hibernate a validé le schéma au démarrage du backend. L'endpoint `/api/auth/csrf` a répondu HTTP 200. La base contient toujours 13 comptes et 6 demandes ; sa version Flyway est V23.
- `repair` ne restaure pas les comptes éventuellement supprimés par l'ancienne V20 avant la sauvegarde. Il a uniquement réaligné les métadonnées d'historique Flyway. La sauvegarde conserve l'état de la base au moment de sa création, pas un état antérieur.
- Ne pas modifier les migrations déjà appliquées, éditer les checksums SQL à la main ni relancer `repair` sans nécessité. Pour une autre base, confirmer d'abord sa cible, sauvegarder, comparer son schéma et ses données, puis éprouver toute réconciliation sur une restauration isolée. La base de test et la base principale restent indépendantes.

## 4. FRONTEND

Dossier : `frontend/src/`

### 4.1 Entrée et navigation

| Fichier | Rôle | Spécialité |
|---|---|---|
| `main.jsx` | Point d'entrée React | Monte l'application dans `#root`. |
| `App.jsx` | Composant racine | Gère la session (vérification au démarrage), l'utilisateur connecté, la page active, la déconnexion. |
| `app/useTheme.js` | Préférence d'apparence | Gère les modes clair, sombre et système ; mémorise le choix dans le navigateur. Le mode clair est utilisé par défaut. |
| `styles/visual-system.css` | Système visuel commun | Centralise les surfaces, couleurs et ajustements des thèmes pour l'ensemble des pages. |
| `app/navigation.js` | Configuration de navigation | Définit les groupes et items du menu selon les rôles, dont les journaux réservés à l'administrateur. |
| `vite.config.js` | Configuration Vite | Proxy `/api` vers le backend sur le port 8081 par défaut ; le secret démo n'est transmis qu'en mode dev si la démo est activée. |
| `index.html` | Page HTML de base | Titre, langue française, point de montage et application du thème enregistré avant le rendu. |

### 4.2 API et HTTP

| Fichier | Rôle | Spécialité |
|---|---|---|
| `features/api/http.js` | Client HTTP générique | Récupère le jeton CSRF avant chaque requête non-GET, envoie les cookies, gère les erreurs. |
| `features/auth/authApi.js` | Appels API auth | Utilisateur courant, comptes démo, connexion, déconnexion, réauthentification, signature. |
| `features/accounts/accountsApi.js` | Appels API comptes | Liste, annuaire, création, modification, archivage/réactivation et photo. |
| `features/requests/api/cashRequestsApi.js` | Appels API demandes/bons | Toutes les opérations de la caisse (demandes, validation, comptabilité, bons, visas, décaissement, régularisation, bons d'entrée, autorisations). |
| `features/requests/api/supportingDocumentsApi.js` | Appels API justificatifs | Liste, dépôt, contrôle, téléchargement, disponibilité. |
| `features/contracts/contractsApi.js` | Appels API contrats | Liste, création, modification, archivage, documents, dépôt, téléchargement, historique, disponibilité. |

### 4.3 Authentification

| Fichier | Rôle | Spécialité |
|---|---|---|
| `features/auth/LoginPage.jsx` | Écran de connexion | Formulaire e-mail/mot de passe stylé, bouton accessible pour afficher/masquer le mot de passe et choix de profil pour les comptes à double accès. |
| `features/auth/AccountActivationPage.jsx` | Activation d'un compte | Vérifie le jeton reçu par e-mail et permet à l'employé de choisir son mot de passe. |

### 4.4 Tableau de bord (`dashboard/`)

| Fichier | Rôle | Spécialité |
|---|---|---|
| `pages/OverviewPage.jsx` | Page d'accueil | Charge les demandes, calcule « demandes en cours » et « à traiter », affiche les cartes métriques et raccourcis. |
| `components/WelcomePanel.jsx` | Panneau de bienvenue | Illustration décorative + message. |
| `components/MetricCard.jsx` | Carte indicateur | Affiche icône, valeur, titre, description, état de chargement. |
| `components/QuickAccessPanel.jsx` | Raccourcis | Boutons vers Demandes et Contrats. |

### 4.5 Comptes (`accounts/`)

| Fichier | Rôle | Spécialité |
|---|---|---|
| `AccountsPage.jsx` | Annuaire et organigramme | Annuaire filtrable, photos, tiroirs, actions par rôle et arborescence N+1/N+2 dynamique. |

### Création administrative, matricules et hiérarchie

1. Seul un administrateur crée un compte depuis **Ressources humaines → Employés → +**. Le comptable ne crée ni ne modifie les comptes.
2. Le matricule est généré côté serveur : séquence globale sur trois chiffres, préfixe `DIGIN` et code département (DEV=`D`, RH=`R`, Chef de projet=`P`, Comptabilité=`C`). Les autres départements connus utilisent leur première lettre normalisée. L'identifiant n'est jamais saisi ni modifié manuellement.
3. L'adresse e-mail doit appartenir au domaine `@diginfactory.com`. La photo JPEG/PNG est facultative et plafonnée à 3 Mo.
4. Le compte est créé en attente d'activation. Un courriel contient l'identifiant, le matricule et un lien à usage unique valable 24 heures ; il ne contient aucun mot de passe. L'employé choisit un mot de passe d'au moins 12 caractères sur la page d'activation. Si l'e-mail d'un compte encore en attente est modifié, l'ancien jeton est remplacé et une nouvelle invitation est envoyée.
5. La hiérarchie n'est pas un processus d'approbation de création : pour les comptes opérationnels, l'administrateur définit les rattachements N+1/N+2, avec le N+2 égal au N+1 du N+1. Le Directeur général et l'administrateur n'ont pas de rattachement opérationnel.
6. La suppression depuis l'annuaire archive le compte sans effacer ses demandes ni son historique. La réactivation d'un compte déjà activé restaure l'accès ; si aucun mot de passe n'existe, le compte revient en attente et reçoit une nouvelle invitation.

Les autorisations sont contrôlées côté serveur, pas seulement masquées dans l'interface. L'administrateur consulte les dossiers employés sans détail de contrat ; le comptable peut consulter le dossier et les contrats, mais pas gérer les comptes. Les tiroirs se ferment par **X** ou **Échap**, et non par clic sur le fond. L'organigramme est dynamique et signale les rattachements manquants ou cycliques.

### 4.6 Demandes de caisse (`requests/`)

| Fichier | Rôle | Spécialité |
|---|---|---|
| `pages/CashRequestsPage.jsx` | Page principale de la caisse | Liste et actions du circuit des demandes ; stepper des étapes demande/N+1/N+2/comptabilité/bon/régularisation ; suivi des trois visas sur les bons ; aperçu imprimable. |
| `pages/SupportingDocumentsPage.jsx` | Page des justificatifs | Dépôt et suivi du contrôle des pièces d'une mission décaissée. |
| `pages/RegularizationPanel.jsx` | Panneau de régularisation | Résumé des montants, émission de bons d'entrée, visas, autorisations du DG, clôture. |
| `components/RequestForm.jsx` | Formulaire de demande | Saisie de la mission, prévisualisation avant enregistrement. |
| `components/RequestPreview.jsx` | Aperçu de la demande | Affiche les valeurs saisies, demande confirmation avant création. |

### 4.7 Contrats (`contracts/`)

| Fichier | Rôle | Spécialité |
|---|---|---|
| `ContractsPage.jsx` | Page des contrats de travail | Gestion (création/modification/archivage) réservée au comptable ; consultation du contrat personnel pour l'employé ; aucun accès administrateur. Les pièces acceptées sont des PDF. |

### 4.8 Composants partagés

| Fichier | Rôle | Spécialité |
|---|---|---|
| `components/layout/AppLayout.jsx` | Cadre de l'application | Sidebar + Topbar + contenu. |
| `components/layout/Sidebar.jsx` | Menu latéral | Navigation par groupes selon le rôle et le profil actif ; logo adapté à la largeur de la barre latérale. |
| `components/layout/Topbar.jsx` | Barre supérieure | Titre de page, profil, déconnexion. |
| `components/icons/Icon.jsx` | Icônes | Mappe des noms lisibles vers des icônes Ant Design. |
| `features/workspace/pages/PlaceholderPage.jsx` | Page « en préparation » | Affichée pour les modules non encore réalisés. |

---

## 5. Tests

Dossier : `backend/src/test/`

| Fichier | Ce qu'il teste |
|---|---|
| `BackendApplicationTests.java` | Le contexte Spring démarre correctement. |
| `accounts/AccountServiceTests.java` | Création de comptes, hiérarchie, désactivation, doublons et restauration d'un compte archivé sans mot de passe. |
| `accounts/EmployeeIdentifierGeneratorTests.java` | Format global, codes département, département non listé et limite à trois chiffres. |
| `cash/CashRequestControllerTests.java` | Circuit complet : création, validation N1/N2, montant, émission de bon numéroté, visas distincts, décaissement. |
| `cash/CashRegularizationTests.java` | Régularisation : bons d'entrée, visas, autorisations, clôture. |
| `cash/FrenchAmountInWordsTests.java` | Conversion montant → lettres, rejets des valeurs invalides. |
| `cash/SupportingDocumentEncryptionMigrationTests.java` | Migration de chiffrement des justificatifs. |
| `contracts/ContractServiceTests.java` | Règles métier des contrats. |
| `contracts/ContractDocumentCryptoTests.java` | Chiffrement/déchiffrement des PDF de contrat. |
| `security/AuthControllerTests.java` | Réauthentification, signature PNG, accès interdit à l'administrateur. |

---

## 6. Démarrage rapide

1. Copier `backend/.env.example` → `backend/.env` et définir l'admin initial (e-mail + mot de passe ≥ 12 caractères).
2. Dans `backend/.env`, renseigner les identifiants PostgreSQL. Pour envoyer les invitations de comptes, configurer aussi `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` et `APP_FRONTEND_URL`. Sans serveur SMTP ou expéditeur configuré, la création ou la réinvitation échoue explicitement et ne laisse pas de compte inaccessible.
3. L'administrateur initial se configure via `APP_BOOTSTRAP_ADMIN_EMAIL` et `APP_BOOTSTRAP_ADMIN_PASSWORD` (12 caractères minimum), puis lancer `Set-Location backend; .\mvnw.cmd spring-boot:run` dans PowerShell (port 8081).
4. Copier `frontend/.env.example` vers `frontend/.env` si nécessaire, puis démarrer le frontend avec `Set-Location frontend; npm run dev` (port 5173 ; proxy API vers 8081).
5. Ouvrir `http://localhost:5173`.

---

## 7. Statuts et circuit d'une demande (résumé)

```
BROUILLON → SOUMISE → (VALIDEE_N1 si N+1≠DG) → VALIDEE → MONTANT_ARRETE → BON_EMIS → (visas) → DECAISSEE → EN_REGULARISATION → REGULARISEE
   ↘ A_CORRIGER (rejet) → resoumission possible
   ↘ ANNULEE (annulation possible tant que non décaissée)
```

- **Brouillon** : créé par un utilisateur actif (sauf admin).
- **Soumise** : transmise au N+1.
- **Validée N+1 / Validée** : selon que le N+1 est le DG (une seule validation) ou non.
- **À corriger** : rejetée par un validateur ; le demandeur corrige et resoumet.
- **Montant arrêté** : la comptabilité fixe le montant définitif.
- **Bon émis** : un bon numéroté est créé (montant en lettres automatique).
- **Décaissée** : après les 3 visas distincts et l'enregistrement de l'origine des fonds.
- **En régularisation** : automatique le lendemain de la fin de mission ; saisie de justificatifs et émission de bons d'entrée pour solder le solde.
- **Régularisée** : clôturée lorsque le solde est à zéro et qu'aucun justificatif n'attend le contrôle.

Chaque visa requiert une signature PNG enregistrée, une nouvelle confirmation du mot de passe et un signataire différent. La réauthentification associe à la session l'identité et l'heure de confirmation ; l'API du visa consomme ces valeurs pour empêcher leur réutilisation. Le dépôt des justificatifs reste bloqué si ClamAV ou la clé de chiffrement ne sont pas opérationnels.

---

## 8. Points clés à retenir (pour expliquer à quelqu'un)

- Le projet est une **application web complète** : frontend React + backend Spring Boot + base de données.
- Le **backend** contient toute la logique métier et la sécurité ; le **frontend** est une interface.
- Les **comptes** ont des rôles et une hiérarchie N+1/N+2 ; l'administrateur rattache chaque nouveau compte aux responsables actifs correspondant à l'organisation réelle.
- L’**organigramme** est disponible depuis le menu des profils connectés autorisés ; seuls les administrateurs peuvent modifier les comptes.
- Les **demandes de caisse** suivent un circuit de validation strict, historisé.
- Les **bons de caisse** sont numérotés, signés par 3 personnes différentes, puis décaissés.
- La **régularisation** solde les fonds décaissés via des bons d'entrée et des justificatifs.
- Les **contrats de travail** sont créés en brouillon puis activés par le dépôt d'un PDF signé.
- La sécurité utilise **session + CSRF + BCrypt**, avec réauthentification pour les visas.
- La base de données est gérée par **Flyway** (migrations versionnées).
- Les tests backend utilisent une base distincte nommée `caisse_contrat_test` ; définir `TEST_DATABASE_PASSWORD` si PostgreSQL l'exige.
- Les fichiers téléversés sont analysés par **ClamAV** et chiffrés en **AES-GCM**.

---

*Document généré pour le projet Caisse Contrat.*

## Mises à jour et vérifications du 3 décembre 2026

- **Démarrage cohérent** : backend sur le port 8081 par défaut et proxy Vite aligné sur ce même port ; les deux valeurs peuvent être remplacées par configuration.
- **Connexion** : page de connexion stylée, bouton œil utilisable au clavier pour afficher/masquer le mot de passe, et aucun mot de passe administrateur de secours codé dans l'application. L'administrateur initial doit être configuré dans `backend/.env`.
- **Création de comptes** : seul l'administrateur crée directement les comptes actifs depuis l'annuaire ; les responsables N+1/N+2 restent des liens hiérarchiques, sans rôle d'approbation de compte.
- **Organigramme** : accessible depuis le menu des profils connectés autorisés ; les fonctions d'administration restent réservées à l'administrateur. La couleur bleue principale de la barre latérale est conservée et le logo s'adapte à sa largeur.
- **PostgreSQL** : V19 désactive les comptes démo au lieu de les effacer ; V20 ne supprime plus de comptes ; V22 normalise les anciens statuts et les horodatages. Le baseline des bases historiques est V15.
- **Tests réalisés** : compilation de production Vite, analyse Oxlint et suite Maven sur `caisse_contrat_test` avec PostgreSQL 19 ; Flyway a validé 22 migrations et Hibernate a validé le schéma.
- **Résultats de cette vérification** : 37 tests Maven réussis, build frontend réussi ; Oxlint termine avec des avertissements existants.
- **Base principale (constat du 3 décembre)** : V21, checksums V19/V20 discordants ; le démarrage était bloqué. Cette situation a été réconciliée le 6 décembre, voir l'état Flyway actuel plus haut.
- **Migration H2 vers PostgreSQL** : le script PowerShell détecte que sa classe de migration est absente et s'arrête avant toute sauvegarde ou opération sur les bases. L'import H2 n'est donc pas disponible dans cette version du dépôt.
- **Limite de vérification** : le lint termine avec des avertissements React préexistants sur d'autres pages ; le build et les tests backend passent, ce qui ne permet pas de garantir l'absence absolue de tout défaut en production.

## Mises à jour et vérifications du 4 décembre 2026

- **Organigramme** : l'arbre n'est plus réparti dans quatre départements codés en dur. Il suit récursivement les identifiants de responsables enregistrés, affiche le poste, le service, le N+1 et le N+2, s'adapte aux départements déjà présents et isole les rattachements cycliques ou à vérifier.
- **Refonte visuelle et thèmes** : les pages partagent maintenant une palette et des surfaces plus actuelles. L'organigramme utilise des cartes de collaborateurs, badges, connecteurs, survols et animations discrètes, avec adaptation mobile. Le sélecteur d'apparence propose Clair (par défaut), Sombre et Système ; le choix est conservé dans le navigateur.
- **Comptes administrateur** : un compte administrateur n'a pas besoin d'un supérieur opérationnel. La création et la modification respectent cette règle ; aucun contrôle de compte par N+1/N+2 n'est réintroduit.
- **Navigation** : le menu Organigramme est accessible aux comptes connectés, tandis que le backend continue de réserver les opérations d'écriture des comptes à l'administrateur. Une URL inconnue renvoie maintenant vers l'accueil au lieu de tenter de lire une page inexistante.
- **Vérification visuelle** : la connexion, le bouton d'affichage/masquage du mot de passe, le logo sur la barre latérale et l'accès Organigramme d'un compte comptable ont été vérifiés dans le navigateur. La couleur bleue principale de la barre latérale est conservée.
- **Tests** : la vérification initiale du 4 décembre comptait 38 tests Maven sur `caisse_contrat_test` en V22 ; la validation finale après l'annuaire et la migration V23 compte 43 tests réussis. `npm run build` passe. `npm run lint` se termine avec des avertissements React préexistants sur d'autres écrans.
- **Sécurité des données au 4 décembre** : aucun `repair` ni migration n'avaient encore été exécutés sur `caisse_contrat` ; l'écart de checksums était alors en attente de résolution.
- **Type de projet** : ce dépôt reste une application web React/Spring Boot ; il ne contient pas de projet Android et ne produit pas d'APK.

### Annuaire, contrats, invitations et circuit — validation finale du 4 décembre

- **Annuaire** : filtres par état, département, type de contrat et dates de création ; tiroir de dossier avec photo ; actions Ant Design ; archivage réversible et conservation des historiques. Les tiroirs se ferment par X ou Échap, pas par clic à l'extérieur.
- **Matricule** : séquence globale `DIGIN` + trois chiffres + code département. Les codes convenus sont DEV=`D`, RH=`R`, Chef de projet=`P`, Comptabilité=`C` ; les autres services reçoivent leur initiale normalisée. Au-delà de 999, l'API renvoie une erreur explicite plutôt que de produire un format incorrect.
- **Invitations** : seul l'administrateur crée les comptes. Les e-mails doivent finir par `@diginfactory.com`. Les photos JPEG/PNG sont facultatives (3 Mo maximum). Un jeton aléatoire, haché en base, permet de choisir le mot de passe pendant 24 heures ; aucun mot de passe ne part par e-mail. Une modification d'adresse d'un compte en attente déclenche une nouvelle invitation ; l'archivage invalide son jeton.
- **Contrats** : le comptable seul crée, modifie et archive les contrats ; un employé ne consulte que le sien ; l'administrateur n'accède pas aux contrats. L'archivage conserve les PDF et l'historique. Le dépôt accepte un PDF (10 Mo maximum), contrairement à une ancienne indication d'interface qui mentionnait aussi les photos.
- **Caisse et journal** : un stepper présente demande, validations N+1/N+2, comptabilité, bon/visas et régularisation ; les trois visas du bon sont marqués séparément. La consultation du journal d'activité est réservée à l'administrateur côté API et menu.
- **Vérification finale** : Flyway a validé V1–V23 sur `caisse_contrat_test`, appliqué V23, puis Hibernate a validé le schéma ; 43 tests Maven passent. Le build frontend passe. Oxlint conserve des avertissements React sur les effets d'autres pages et Vite signale un bundle JavaScript supérieur à 500 kB. Aucun de ces résultats ne prouve l'absence absolue de défaut en production.

### Test end-to-end complet du 4 décembre 2026

Après correction du proxy Vite, qui doit cibler explicitement `127.0.0.1:8081`, une session complète a été réalisée sur `caisse_contrat_test` :

1. Connexion administrateur réussie ; annuaire des employés, filtres, onglets, bouton de création et actions visibles.
2. Organigramme vérifié avec Direction générale, comptabilité, N+1, N+2 et bénéficiaire reliés dynamiquement.
3. Thème sombre appliqué et vérifié ; tiroir employé ouvert puis fermé avec la touche Échap.
4. Journal des actions consultable par l'administrateur.
5. Création d'une demande de caisse synthétique ; prévisualisation, brouillon et soumission réussis.
6. Validation N+1 puis N+2 réussie ; les étapes sont visibles dans le stepper.
7. Arrêt du montant à 150 000 FCFA et émission du bon n° 000002 en comptabilité.
8. Trois visas distincts enregistrés : caisse, direction/N+2, puis bénéficiaire.
9. Décaissement enregistré avec origine BNI.
10. Justificatif PNG de 50 000 FCFA téléversé par le bénéficiaire, puis accepté par la comptabilité.
11. La mission de test a été ramenée à sa date de fin du jour dans `caisse_contrat_test` ; le redémarrage du backend l'a passée en `EN_REGULARISATION`.
12. Le panneau affiche 150 000 FCFA décaissés, 50 000 FCFA justifiés acceptés et un solde de 100 000 FCFA.

Les mots de passe synthétiques utilisés ont été réinitialisés uniquement dans `caisse_contrat_test`. Au 4 décembre, aucun `repair`, aucune migration et aucune écriture applicative n'avaient été effectués sur `caisse_contrat`.

## Mise a jour 2026-11-19
- Justificatifs de depenses : defilement automatique vers le message d'erreur lorsqu'un montant accepte depasserait le solde restant a regulariser.

## Bilan détaillé des modifications et des tests — 3 et 4 décembre 2026

Cette section rassemble les changements vérifiés pendant les essais de l'application. Les tests applicatifs et les essais de parcours ont été effectués sur `caisse_contrat_test`, jamais sur la base principale `caisse_contrat`.

### Hiérarchie inspirée du parrainage : fonctionnement et initialisation

Le terme « parrainage » décrit ici une chaîne de rattachements hiérarchiques. Il ne s'agit pas d'un système d'invitation par code, de commission ou de rattachement automatique à partir d'un lien de parrainage. Chaque relation est enregistrée explicitement par l'administrateur.

Dans `user_accounts`, chaque compte possède des références vers d'autres comptes :

- `manager_n1_id` désigne le responsable direct (N+1) ;
- `manager_n2_id` désigne le responsable du N+1 (N+2).

Ces colonnes sont des références à la même table des comptes. L'API retourne les identifiants et les noms des deux responsables ; l'interface construit l'arbre à partir des liens N+1 réels, au lieu de ranger artificiellement les personnes dans une liste fixe de services.

#### Ordre d'initialisation recommandé

Pour créer une chaîne cohérente, l'administrateur procède du sommet vers la base :

1. Créer le Directeur général en premier. Il est une racine de l'organigramme et n'a ni N+1 ni N+2.
2. Créer les responsables directement rattachés au Directeur général, en choisissant celui-ci comme N+1. Comme le N+1 est le Directeur général, aucun N+2 n'est requis.
3. Créer les responsables de niveau suivant en choisissant leur responsable direct comme N+1. Le N+2 correspond alors au supérieur N+1 de ce responsable.
4. Créer les autres collaborateurs et choisir leur N+1. L'interface propose automatiquement comme N+2 le N+1 du responsable sélectionné, lorsque celui-ci en possède un. L'administrateur confirme puis enregistre le rattachement.
5. Répéter cette opération pour chaque nouvelle personne ou corriger les liens depuis la fiche d'un compte existant.

Exemple : `Direction générale → Responsable N+2 → Responsable N+1 → Collaborateur`. Pour le collaborateur, le N+1 est le responsable direct et le N+2 est le supérieur de ce responsable. Si un collaborateur dépend directement de la Direction générale, la chaîne s'arrête à celle-ci.

#### Contrôles de cohérence

- Seuls les comptes actifs peuvent être choisis comme responsables.
- Un compte ne peut pas être son propre supérieur ; le même compte ne peut pas servir simultanément de N+1 et de N+2.
- Pour un compte rattaché à un N+1 autre que le Directeur général, le N+2 doit être exactement le supérieur N+1 de ce responsable. Une chaîne incohérente est rejetée par le backend, même si une requête contourne l'interface.
- Le Directeur général n'a pas de supérieur opérationnel. L'administrateur est également hors de cette hiérarchie et ne peut pas être choisi comme supérieur.
- Les membres désactivés ne sont pas affichés comme membres actifs de l'organigramme. Les comptes actifs qui n'ont pas de rattachement valide sont signalés à vérifier ; les liens cycliques ne sont pas parcourus indéfiniment.

#### Ce qui a été fait pour initialiser les essais — et ce qui ne l'a pas été

Pour le parcours de vérification, des comptes synthétiques ont été créés dans `caisse_contrat_test` au moyen de l'écran d'administration, dans l'ordre nécessaire à leurs rattachements. La chaîne de test comprenait une Direction générale, des responsables de niveaux successifs et un collaborateur ; un compte de comptabilité a aussi servi aux opérations de caisse. L'organigramme a ensuite été vérifié avec un compte non administrateur.

Aucun script n'a attribué automatiquement un parrain à tous les comptes déjà présents et aucune migration n'a rempli en masse les liens manquants. Cette précaution évite d'inventer une structure qui ne correspondrait pas à l'organisation réelle. Pour intégrer les comptes existants, l'administrateur doit vérifier leur responsable réel et les rattacher depuis l'écran de gestion des comptes.

### Gestion des comptes et navigation

- La création de comptes est une opération d'administration : le compte attend l'activation par e-mail. Le N+1 et le N+2 définissent la ligne hiérarchique ; ils ne valident pas la création du compte.
- Les opérations d'écriture (création, modification, suspension, archivage et réactivation) sont contrôlées côté serveur par le rôle administrateur, et pas seulement cachées dans l'interface.
- L'annuaire exige une adresse `@diginfactory.com`. Le matricule est généré par séquence globale ; la photo est optionnelle. L'invitation contient un lien à usage unique et ne transmet jamais de mot de passe.
- Le comptable consulte l'annuaire et gère uniquement les contrats ; l'administrateur ne consulte pas les détails contractuels. L'archivage de compte ou contrat préserve l'historique.
- Les comptes connectés autorisés peuvent consulter l'équipe et l'organigramme depuis le menu. L'accès à la consultation ne leur donne pas les droits de modification.
- Un compte administrateur peut être créé ou modifié sans responsable opérationnel.
- Une URL authentifiée inconnue renvoie maintenant vers la page d'accueil au lieu de tenter d'afficher une page inexistante.

### Interface, connexion et préférences visuelles

- La connexion comporte une présentation retravaillée et un bouton permettant d'afficher ou de masquer le mot de passe.
- Le bleu principal de la barre latérale a été conservé ; le logo et les éléments de navigation s'adaptent à sa largeur.
- Les pages et l'organigramme utilisent des cartes, des badges, des connecteurs, des états de survol et une mise en page adaptée aux petits écrans.
- Le choix de thème propose **Clair** (valeur par défaut), **Sombre** et **Système** ; la préférence est conservée dans le navigateur.
- Le contrôle visuel dans le navigateur a confirmé le bouton de visibilité du mot de passe, l'accès d'un compte comptable au menu d'organigramme, l'affichage de la hiérarchie de test et le comportement de repli d'une URL inconnue.

### Essais de caisse et corrections associées

Un parcours synthétique a été exécuté dans la base de test : création et soumission d'une demande, validations successives, émission du bon, visas des rôles concernés, décaissement, régularisation, dépôt d'un justificatif synthétique analysé par ClamAV, contrôle comptable et clôture. Le parcours a atteint le statut `REGULARISEE` avec un solde restant nul. Les enregistrements applicatifs de test ont été conservés dans la base de test ; ils ne sont pas des données de production.

Les essais ont aussi révélé et permis de corriger deux défauts directement liés à ce parcours :

- après réauthentification, les informations de session nécessaires à l'enregistrement d'un visa n'étaient pas définies correctement ;
- le bouton d'ouverture des justificatifs utilisait un identifiant de page invalide.

Le dépôt de justificatifs dépend d'un service antivirus opérationnel et du chiffrement configuré. Le test a utilisé ClamAV sur un port de test distinct ; le contrôle antivirus n'a pas été contourné.

### Tests techniques et résultat

- Suite Maven backend : **38 tests réussis, aucune erreur ni échec**, contre PostgreSQL `caisse_contrat_test`.
- Flyway a validé les migrations jusqu'à V22 sur la base de test et Hibernate a validé le schéma.
- `npm run build` a réussi.
- `npm run lint` s'est terminé avec des avertissements React existants sur d'autres écrans ; un lint réussi n'est donc pas à interpréter comme une garantie d'absence de tout défaut.
- Les tests de demandes, événements et bons ont été rendus indépendants des enregistrements de test déjà présents, afin qu'ils ne supposent plus une base vide.
- Le projet est une application web React/Spring Boot ; aucun projet Android n'est présent dans ce dépôt et aucun APK n'a été construit.

### État PostgreSQL : distinction impérative entre les deux bases

`caisse_contrat_test` et `caisse_contrat` sont deux bases indépendantes. Les tests ont été explicitement dirigés vers la première. Les écritures et comptes synthétiques du parcours ne sont pas copiés vers la seconde.

Au 4 décembre, la base principale avait été sauvegardée et inspectée séparément, mais restait en V21 avec les checksums V19/V20 discordants ; V22 n'y était pas appliquée. Une ancienne version de V20 avait supprimé des comptes non administrateurs. La réconciliation réalisée le 6 décembre est décrite dans la section « État et résolution Flyway » ci-dessus.

La base principale est maintenant en V23 et le backend a démarré avec succès. La sauvegarde du 6 décembre conserve l'état observé avant la réparation ; elle ne récupère pas d'éventuelles suppressions antérieures.



# Le parcours, de l’administrateur à l’employé

Pour se représenter l’application, imagine trois éléments qui se passent les informations :

**Le navigateur** affiche les pages → **le backend Spring Boot** vérifie les demandes et applique les règles → **PostgreSQL** conserve les comptes, les opérations et leur historique.

Le navigateur ne décide donc pas, à lui seul, si une opération est permise. Il envoie une demande à l’API ; le backend vérifie qui la fait, si elle respecte les règles, puis enregistre le résultat en base.

## 1. L’administrateur prépare l’équipe

Au démarrage, le compte administrateur initial est créé ou rétabli à partir de paramètres configurés hors du code. Ensuite, l’administrateur passe par l’annuaire pour créer les comptes employés.

Lorsqu’il crée un compte, le backend :

1. vérifie les informations reçues et que l’adresse e-mail est valide ;
2. génère le matricule à partir d’une séquence en base ;
3. vérifie les liens hiérarchiques N+1 et N+2 ;
4. enregistre le compte en attente d’activation ;
5. envoie une invitation par e-mail.

Le mot de passe n’est pas envoyé par e-mail. L’invitation contient un lien à usage unique, valable 24 heures. En base, le backend conserve **l’empreinte du jeton**, pas le jeton lisible. L’employé choisit son mot de passe en suivant le lien ; le backend le hache ensuite avant de le conserver. Ces règles sont notamment dans `AccountController.java`, `AccountService.java` et `AccountActivationService.java`.

L’administrateur définit aussi les responsables de l’employé. Ce rattachement sert notamment à déterminer le circuit de validation d’une demande de caisse. Le backend s’assure que les responsables existent, sont actifs et que le N+2 correspond bien au supérieur du N+1. Ce n’est pas un circuit d’approbation du compte : les responsables n’ont pas à approuver la création de l’employé.

Enfin, archiver un compte ne supprime pas ses anciennes demandes ni son historique. Cela désactive l’accès tout en conservant les données associées.

## 2. L’employé se connecte

Quand l’employé saisit son e-mail et son mot de passe, le backend vérifie le mot de passe haché et l’état du compte. Si tout est correct, il ouvre une session. Les requêtes qui modifient des données utilisent aussi une protection CSRF.

Les rôles et les permissions sont contrôlés **par le backend**, même si l’interface masque certaines actions. Par exemple, l’administrateur gère les comptes, tandis que le comptable gère les contrats. La configuration des accès se trouve dans `SecurityConfig.java`.

## 3. L’employé soumet une demande de caisse

L’employé saisit les informations de sa mission et enregistre la demande. Le backend l’associe à son compte et la conserve comme brouillon. Lorsqu’il la soumet, le backend détermine les personnes qui devront intervenir, à partir de la hiérarchie et des règles du circuit.

Le parcours habituel est :

**Brouillon → Soumise → validation N+1 → validation N+2 → traitement comptable**

Le circuit peut varier selon le rôle et la position du demandeur. Le backend vérifie à chaque étape que la personne qui agit est bien autorisée et que la demande est dans le bon état. Une demande refusée revient à l’employé pour correction ; le motif et les changements d’état sont conservés.

Le comptable fixe ensuite le montant définitif. Il ne s’agit pas seulement d’un montant affiché à l’écran : le backend vérifie que la demande a été validée et que l’utilisateur a les droits nécessaires avant de l’enregistrer. Le déroulement des demandes est géré dans `CashRequestService.java`.

## 4. Le bon est émis, signé, puis décaissé

Une fois le montant arrêté, la comptabilité émet le bon. Le backend attribue un numéro à partir d’une séquence verrouillée en base afin d’éviter que deux bons reçoivent le même numéro. Il calcule aussi le montant en lettres.

Trois personnes distinctes doivent ensuite apposer les visas prévus : **Direction, Caisse et bénéficiaire**. Pour chaque visa, le backend vérifie le rôle de la personne, sa signature enregistrée et une confirmation récente de son identité. Il conserve le visa et une copie de la signature utilisée.

La comptabilité peut enregistrer le décaissement seulement lorsque les trois visas sont présents. La date, l’origine des fonds et la personne qui enregistre l’opération sont conservées. Le système garde ainsi la trace du décaissement ; ce parcours décrit un **enregistrement dans l’application**, pas un ordre de virement bancaire automatique. Le détail est dans `CashVoucherService.java`.

## 5. Après la mission : justificatifs et régularisation

À la fin de la mission, le backend peut faire passer automatiquement la demande en régularisation. L’employé dépose alors ses justificatifs. Le backend vérifie les droits, fait analyser les fichiers par l’antivirus configuré et chiffre les pièces avant leur conservation.

La comptabilité contrôle les justificatifs et les accepte ou les rejette. Le système calcule alors le solde à régulariser en tenant compte du montant décaissé, des justificatifs acceptés et des retours de fonds.

Si de l’argent est rendu, la comptabilité émet un bon d’entrée. Un retour ultérieur au premier peut nécessiter une autorisation du Directeur général. Chaque bon d’entrée doit lui aussi recevoir ses visas.

La régularisation ne peut être clôturée que si le solde est nul, qu’aucun justificatif n’attend un contrôle et que les bons d’entrée ont leurs visas. Les règles sont dans `CashReturnService.java`.

## 6. Les contrats de travail

Le comptable crée et gère les contrats. Il peut déposer le PDF signé ; le backend vérifie le fichier, le fait analyser par l’antivirus, le chiffre et conserve ses versions ainsi que les événements associés.

L’employé peut consulter son propre contrat, mais pas ceux des autres. L’administrateur ne consulte pas les détails des contrats. Ces contrôles se trouvent dans `ContractService.java`.

## 7. Ce que la base de données conserve

Les grandes familles de données sont :

- `user_accounts` : comptes, rôles, statuts et responsables N+1/N+2 ;
- `cash_requests` et `cash_request_events` : demandes et historique des décisions ;
- les tables de bons, de visas et de décaissements ;
- les tables des justificatifs et des bons d’entrée ;
- les tables des contrats, PDF et événements ;
- les photos, signatures, jetons d’activation et événements d’audit.

Les relations entre ces données sont protégées par des identifiants et des clés étrangères. Par exemple, une demande référence son demandeur, et un visa référence le bon et la personne qui l’a apposé. Cela permet de garder les opérations reliées à leurs auteurs et à leurs documents.

Les scripts **Flyway** font évoluer le schéma de façon versionnée au démarrage ; Hibernate vérifie ensuite que le schéma correspond aux entités Java. Les migrations sont dans `db/migration`. Pour la vue d’ensemble du projet, voir aussi `DOCUMENTATION_PROJET.md`.

## En résumé

**L’administrateur crée et rattache les comptes. L’employé active son compte, puis soumet une demande. Les responsables et la comptabilité la traitent selon leurs droits. Le backend contrôle chaque étape, et la base conserve le résultat ainsi que l’historique.** Les contrats et la régularisation suivent le même principe : l’interface facilite le parcours, mais ce sont les règles du backend qui déterminent ce qui peut réellement être fait.

**Point important sur les bases :** `caisse_contrat_test` et `caisse_contrat` sont deux bases indépendantes. Les tests applicatifs synthétiques ont été exécutés sur la base de test ; le 6 décembre, la base principale a été séparément réconciliée jusqu'à V23 et le backend a été vérifié en démarrage. La sauvegarde et l'avertissement sur d'éventuelles suppressions historiques sont documentés dans la section Flyway.