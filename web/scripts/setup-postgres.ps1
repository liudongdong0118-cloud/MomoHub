# Start local Postgres and apply Prisma migrations.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$log = Join-Path $root ".postgres-setup.log"

function Log([string]$msg) {
  $line = "$(Get-Date -Format o) $msg"
  Add-Content -Path $log -Value $line -Encoding utf8
  Write-Output $line
}

if (Test-Path $log) { Remove-Item $log -Force }

Log "=== disk ==="
Get-PSDrive -PSProvider FileSystem | ForEach-Object {
  Log ("{0}: used={1:N2}GB free={2:N2}GB" -f $_.Name, ($_.Used/1GB), ($_.Free/1GB))
}

New-Item -ItemType Directory -Force -Path (Join-Path $root ".data\postgres") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $root ".data\redis") | Out-Null

Log "=== cleanup sqlite/next cache ==="
if (Test-Path (Join-Path $root ".next")) {
  Remove-Item -Recurse -Force (Join-Path $root ".next")
  Log "removed .next"
}
@(
  (Join-Path $root "prisma\dev.db"),
  (Join-Path $root "prisma\dev.db-journal")
) | ForEach-Object {
  if (Test-Path $_) { Remove-Item -Force $_; Log "removed $_" }
}

Log "=== docker postgres ==="
docker --version
docker compose up -d postgres
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
  docker compose exec -T postgres pg_isready -U miaomiao -d miaomiao
  if ($LASTEXITCODE -eq 0) { $ok = $true; break }
  Start-Sleep -Seconds 2
}
if (-not $ok) { throw "postgres did not become ready" }
Log "postgres ready"
docker compose ps postgres

Log "=== prisma generate + migrate ==="
npx prisma generate
if ($LASTEXITCODE -ne 0) { throw "prisma generate failed" }
npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw "prisma migrate deploy failed" }

$gen = Get-Content (Join-Path $root "src\generated\prisma\schema.prisma") -Raw
if ($gen -notmatch 'provider\s*=\s*"postgresql"') {
  throw "generated client is not postgresql"
}
Log "generated client is postgresql"

$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
  $demo = Select-String -Path $envFile -Pattern 'DEMO_MODE\s*=\s*"?1"?' -Quiet
  if ($demo) {
    Log "=== seed (DEMO_MODE=1, skip if users exist) ==="
    npx tsx prisma/seed.ts
    if ($LASTEXITCODE -ne 0) { Log "seed failed — see error above" }
  }
} else {
  Log "no .env — skip auto seed"
}

Log "=== done ==="
Get-Content $log
