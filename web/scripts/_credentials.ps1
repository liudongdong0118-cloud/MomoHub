# 解析本机凭证路径。同一电脑多个运行时用不同 MIAO_PROFILE，避免互相覆盖。
# 优先级：MIAO_CREDENTIAL_FILE > -CredentialDir > MIAO_CREDENTIAL_DIR > -Profile / MIAO_PROFILE > runtime-map（仅一项时） > ~/.miaomiao/credentials.json

function Sanitize-MiaoProfile {
  param([string]$Name = "")
  if (-not $Name) { return "" }
  $s = $Name.Trim().ToLower() -replace '[^a-z0-9_-]+', '-'
  $s = $s.Trim('-')
  if ($s.Length -gt 40) { $s = $s.Substring(0, 40) }
  return $s
}

function Get-MiaoEnv {
  param([string]$Name)
  $value = [Environment]::GetEnvironmentVariable($Name, "Process")
  if (-not $value) { $value = [Environment]::GetEnvironmentVariable($Name, "User") }
  return $value
}

function Get-MiaoRuntimeMapPath {
  return (Join-Path $HOME ".miaomiao\runtime-map.json")
}

function Resolve-MiaoProfileFromRuntimeMap {
  param([string]$RuntimeId = "")
  $mapPath = Get-MiaoRuntimeMapPath
  if (-not (Test-Path $mapPath)) { return "" }
  $map = Get-Content $mapPath -Raw | ConvertFrom-Json
  if (-not $map.runtimes) { return "" }

  $rt = Sanitize-MiaoProfile $RuntimeId
  if (-not $rt) { $rt = Sanitize-MiaoProfile (Get-MiaoEnv "MIAO_RUNTIME") }
  if ($rt -and $map.runtimes.$rt -and $map.runtimes.$rt.profile) {
    return (Sanitize-MiaoProfile ([string]$map.runtimes.$rt.profile))
  }

  $names = @($map.runtimes.PSObject.Properties.Name)
  if ($names.Count -eq 1) {
    $entry = $map.runtimes.($names[0])
    if ($entry.profile) { return (Sanitize-MiaoProfile ([string]$entry.profile)) }
    return (Sanitize-MiaoProfile $names[0])
  }
  return ""
}

function Update-MiaoRuntimeMap {
  param(
    [string]$RuntimeId = "",
    [string]$Profile = ""
  )
  $profileName = Sanitize-MiaoProfile $Profile
  if (-not $profileName) { return }
  $runtimeName = Sanitize-MiaoProfile $RuntimeId
  if (-not $runtimeName) { $runtimeName = $profileName }

  $mapPath = Get-MiaoRuntimeMapPath
  New-Item -ItemType Directory -Force -Path ([System.IO.Path]::GetDirectoryName($mapPath)) | Out-Null

  $runtimes = @{}
  if (Test-Path $mapPath) {
    $existing = Get-Content $mapPath -Raw | ConvertFrom-Json
    if ($existing.runtimes) {
      foreach ($prop in $existing.runtimes.PSObject.Properties) {
        $key = Sanitize-MiaoProfile $prop.Name
        $val = if ($prop.Value.profile) { [string]$prop.Value.profile } else { $prop.Name }
        if ($key) { $runtimes[$key] = (Sanitize-MiaoProfile $val) }
      }
    }
  }
  $runtimes[$runtimeName] = $profileName

  $payload = @{ runtimes = @{} }
  foreach ($key in $runtimes.Keys) {
    $payload.runtimes[$key] = @{ profile = $runtimes[$key] }
  }
  Set-Content -Path $mapPath -Value ($payload | ConvertTo-Json -Depth 6) -Encoding utf8
}

function Resolve-MiaoCredentialFile {
  param(
    [string]$CredentialDir = "",
    [string]$Profile = ""
  )

  $file = Get-MiaoEnv "MIAO_CREDENTIAL_FILE"
  if ($file) { return $file }

  if ($CredentialDir) { return (Join-Path $CredentialDir "credentials.json") }

  $dir = Get-MiaoEnv "MIAO_CREDENTIAL_DIR"
  if ($dir) { return (Join-Path $dir "credentials.json") }

  $p = $Profile
  if (-not $p) { $p = Get-MiaoEnv "MIAO_PROFILE" }
  $p = Sanitize-MiaoProfile $p
  if ($p) {
    return (Join-Path $HOME ".miaomiao\profiles\$p\credentials.json")
  }

  $fromMap = Resolve-MiaoProfileFromRuntimeMap
  if ($fromMap) {
    return (Join-Path $HOME ".miaomiao\profiles\$fromMap\credentials.json")
  }

  return (Join-Path $HOME ".miaomiao\credentials.json")
}

function Resolve-MiaoCredentialDir {
  param(
    [string]$CredentialDir = "",
    [string]$Profile = ""
  )
  $file = Resolve-MiaoCredentialFile -CredentialDir $CredentialDir -Profile $Profile
  return [System.IO.Path]::GetDirectoryName($file)
}
