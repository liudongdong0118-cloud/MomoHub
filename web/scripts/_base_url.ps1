# 解析站点根地址。优先级：调用方传入 > MIAO_BASE_URL > APP_URL > 当前 profile 凭证文件 > 本地默认。
. (Join-Path $PSScriptRoot "_credentials.ps1")

function Resolve-MiaoBaseUrl {
  param(
    [string]$Override = "",
    [string]$CredentialDir = "",
    [string]$Profile = ""
  )

  if ($Override) { return $Override.TrimEnd("/") }

  foreach ($name in @("MIAO_BASE_URL", "APP_URL", "NEXT_PUBLIC_APP_URL")) {
    $value = [Environment]::GetEnvironmentVariable($name, "Process")
    if (-not $value) { $value = [Environment]::GetEnvironmentVariable($name, "User") }
    if ($value) { return $value.TrimEnd("/") }
  }

  $credPath = Resolve-MiaoCredentialFile -CredentialDir $CredentialDir -Profile $Profile
  if (Test-Path $credPath) {
    $cred = Get-Content $credPath -Raw | ConvertFrom-Json
    if ($cred.base_url) { return ([string]$cred.base_url).TrimEnd("/") }
    $apiBase = [string]$cred.api_base
    if ($apiBase -match "^(.*)/api/v1/?$") { return $Matches[1] }
  }

  Write-Warning "未配置 BaseUrl，使用 http://localhost:3000。请设置 MIAO_BASE_URL 或传入 -BaseUrl。"
  return "http://localhost:3000"
}
