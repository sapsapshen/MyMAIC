$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$base = Join-Path $repoRoot '.local\postgresql-16'
$pgsqlRoot = @(
  (Join-Path $base 'bin-dist\pgsql'),
  (Join-Path $base 'pgsql')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
$pgBin = if ($pgsqlRoot) { Join-Path $pgsqlRoot 'bin' } else { Join-Path $base 'bin-dist\pgsql\bin' }
$dataDir = Join-Path $repoRoot '.local\postgres-data'
$logPath = Join-Path $repoRoot '.local\postgres.log'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$psql = Join-Path $pgBin 'psql.exe'

function Get-ClusterPid {
  param([string]$PidFilePath)

  if (-not (Test-Path $PidFilePath)) {
    return $null
  }

  $pidLine = Get-Content -Path $PidFilePath -TotalCount 1 -ErrorAction SilentlyContinue
  if (-not $pidLine) {
    return $null
  }

  try {
    return [int]$pidLine
  }
  catch {
    return $null
  }
}

function Get-ListeningPid {
  param([int]$Port)

  try {
    $connection = Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -First 1
    if ($connection) {
      return [int]$connection.OwningProcess
    }
  }
  catch {
  }

  return $null
}

if (-not (Test-Path $pgCtl) -or -not (Test-Path $dataDir)) {
  & (Join-Path $PSScriptRoot 'db-bootstrap-local.ps1')
}

if (-not (Test-Path $pgCtl)) {
  throw "Portable PostgreSQL is not installed. Expected pg_ctl at $pgCtl"
}

if (-not (Test-Path $dataDir)) {
  throw "Portable PostgreSQL data directory is missing. Expected data dir at $dataDir"
}

$pidFile = Join-Path $dataDir 'postmaster.pid'
$clusterPid = Get-ClusterPid -PidFilePath $pidFile
$listeningPid = Get-ListeningPid -Port 5432

& $pgCtl -D $dataDir -l $logPath status *> $null
if ($LASTEXITCODE -ne 0) {
  if ($listeningPid -and $clusterPid -and $listeningPid -ne $clusterPid) {
    throw "Port 5432 is already owned by PID $listeningPid, not the local MyMAIC PostgreSQL cluster PID $clusterPid."
  }

  if ($listeningPid -and -not $clusterPid) {
    throw "Port 5432 is already in use by PID $listeningPid. Stop that PostgreSQL instance or change the local port before starting MyMAIC's portable database."
  }

  & $pgCtl -D $dataDir -l $logPath -w start -o '-h 127.0.0.1 -p 5432'
}

$clusterPid = Get-ClusterPid -PidFilePath $pidFile
$listeningPid = Get-ListeningPid -Port 5432
if (-not $clusterPid -or -not $listeningPid -or $clusterPid -ne $listeningPid) {
  throw "Portable PostgreSQL did not bind to 127.0.0.1:5432 as expected. Cluster PID: $clusterPid. Listening PID: $listeningPid."
}

$env:PGPASSWORD = 'postgres'
& $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='mymaic'" | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw 'Portable PostgreSQL started, but the server is not accepting connections.'
}

$exists = & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='mymaic'"
if (($exists | Out-String).Trim() -ne '1') {
  & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE mymaic;'
}

Write-Output 'Portable PostgreSQL is running on 127.0.0.1:5432 (database: mymaic).'
