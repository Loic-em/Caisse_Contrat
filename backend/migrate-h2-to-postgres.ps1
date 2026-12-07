param(
    [string]$H2DatabasePath = (Join-Path $env:USERPROFILE 'caisse-contrat'),
    [string]$PostgresUrl = 'jdbc:postgresql://localhost:5432/caisse_contrat',
    [string]$PostgresUsername = 'postgres'
)

$ErrorActionPreference = 'Stop'
$migratorSource = Join-Path $PSScriptRoot 'src\main\java\com\example\backend\migration\H2ToPostgresMigrator.java'
if (-not (Test-Path -LiteralPath $migratorSource)) {
    throw "Migrateur H2 vers PostgreSQL indisponible : la classe H2ToPostgresMigrator est absente ($migratorSource). Aucune base n'a été modifiée."
}

$databaseFile = "${H2DatabasePath}.mv.db"
if (-not (Test-Path -LiteralPath $databaseFile)) {
    throw "Base H2 introuvable : $databaseFile. Vérifie H2DatabasePath."
}
if (Test-Path -LiteralPath "${H2DatabasePath}.lock.db") {
    throw 'Un verrou H2 est présent. Arrête le backend avant de lancer la migration.'
}

Write-Host 'Vérification du serveur PostgreSQL sur localhost:5432…'
$port = Test-NetConnection -ComputerName localhost -Port 5432 -WarningAction SilentlyContinue
if (-not $port.TcpTestSucceeded) {
    throw 'PostgreSQL ne répond pas sur le port 5432. Démarre le service PostgreSQL puis relance ce script.'
}

$backup = "${databaseFile}.pre-postgresql-$(Get-Date -Format 'yyyyMMdd-HHmmss').bak"
Copy-Item -LiteralPath $databaseFile -Destination $backup
Write-Host "Sauvegarde H2 créée : $backup"

if ([string]::IsNullOrWhiteSpace($env:DATABASE_PASSWORD)) {
    $secure = Read-Host 'Mot de passe du compte PostgreSQL postgres' -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $env:DATABASE_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

Push-Location $PSScriptRoot
try {
    Write-Host 'Compilation du backend et préparation des pilotes JDBC…'
    & .\mvnw.cmd -q '-Dmaven.test.skip=true' package dependency:copy-dependencies '-DincludeScope=runtime' '-DoutputDirectory=target/migration-deps'
    if ($LASTEXITCODE -ne 0) { throw 'La préparation Maven a échoué. Consulte les messages Maven ci-dessus.' }

    $h2UrlPath = $H2DatabasePath.Replace('\', '/')
    $h2Url = "jdbc:h2:file:$h2UrlPath;IFEXISTS=TRUE"
    $classpath = 'target/classes;target/migration-deps/*'

    Write-Host 'Démarrage de la migration. La base H2 sera uniquement lue.'
    & java -cp $classpath com.example.backend.migration.H2ToPostgresMigrator $h2Url $PostgresUrl $PostgresUsername
    if ($LASTEXITCODE -ne 0) { throw 'La migration a échoué. La transaction PostgreSQL a été annulée si elle était en cours.' }

    Write-Host ''
    Write-Host 'Migration terminée. La base H2 originale et sa sauvegarde sont conservées.' -ForegroundColor Green
    Write-Host 'Ajoute DATABASE_PASSWORD dans backend\.env pour que l''application puisse ensuite se connecter à PostgreSQL.'
}
finally {
    Pop-Location
}

