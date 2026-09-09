$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$base = Join-Path $repoRoot '.local\postgresql-16'
$pgCtl = Join-Path $base 'bin-dist\pgsql\bin\pg_ctl.exe'
$dataDir = Join-Path $repoRoot '.local\postgres-data'

if (-not (Test-Path $pgCtl) -or -not (Test-Path $dataDir)) {
  Write-Output 'Portable PostgreSQL is not installed.'
  exit 0
}

& $pgCtl -D $dataDir -w stop -m fast
Write-Output 'Portable PostgreSQL has been stopped.'