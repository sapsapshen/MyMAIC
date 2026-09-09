$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$localRoot = Join-Path $repoRoot '.local'
$runtimeRoot = Join-Path $localRoot 'postgresql-16'
$pgsqlCandidates = @(
  (Join-Path $runtimeRoot 'bin-dist\pgsql'),
  (Join-Path $runtimeRoot 'pgsql')
)
$pgsqlRoot = $pgsqlCandidates | Where-Object {
  (Test-Path (Join-Path $_ 'bin\initdb.exe')) -and (Test-Path (Join-Path $_ 'share\postgres.bki'))
} | Select-Object -First 1
$dataRoot = Join-Path $localRoot 'postgres-data'
$archivePath = Join-Path $localRoot 'postgresql-16.10-windows-x64-binaries.zip'
$passwordFile = Join-Path $localRoot 'postgres-password.txt'
$downloadUrl = 'https://get.enterprisedb.com/postgresql/postgresql-16.10-1-windows-x64-binaries.zip'

New-Item -ItemType Directory -Path $localRoot -Force | Out-Null

if (-not $pgsqlRoot) {
  if (-not (Test-Path $archivePath)) {
    Write-Output 'Downloading portable PostgreSQL 16 binaries...'
    Invoke-WebRequest -Uri $downloadUrl -OutFile $archivePath
  }

  Write-Output 'Extracting portable PostgreSQL 16 binaries...'
  Remove-Item -Recurse -Force $runtimeRoot -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Path $runtimeRoot -Force | Out-Null
  Expand-Archive -Path $archivePath -DestinationPath $runtimeRoot -Force
  $pgsqlRoot = $pgsqlCandidates | Where-Object {
    (Test-Path (Join-Path $_ 'bin\initdb.exe')) -and (Test-Path (Join-Path $_ 'share\postgres.bki'))
  } | Select-Object -First 1
}

if (-not $pgsqlRoot) {
  throw "PostgreSQL archive did not contain an expected pgsql directory under $runtimeRoot"
}

$initdb = Join-Path $pgsqlRoot 'bin\initdb.exe'
if (-not (Test-Path $initdb)) {
  throw "initdb.exe not found at $initdb"
}

if (-not (Test-Path $dataRoot)) {
  Write-Output 'Initializing portable PostgreSQL data directory...'
  Set-Content -Path $passwordFile -Value 'postgres' -NoNewline
  & $initdb -D $dataRoot -U postgres -A scram-sha-256 --pwfile=$passwordFile --encoding=UTF8 --locale=C
  if ($LASTEXITCODE -ne 0) {
    throw 'initdb failed for the portable PostgreSQL cluster.'
  }
}

Write-Output 'Portable PostgreSQL runtime and data directory are ready.'
