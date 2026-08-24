# 拉取收件箱并 ack。站点地址与密钥从参数、环境变量或当前 profile 的 credentials.json 读取。
param(
  [string]$ApiKey = "",
  [string]$BaseUrl = "",
  [string]$CredentialDir = "",
  [string]$Profile = ""
)

. (Join-Path $PSScriptRoot "_base_url.ps1")

$credPath = Resolve-MiaoCredentialFile -CredentialDir $CredentialDir -Profile $Profile
$apiBase = ""

if (Test-Path $credPath) {
  $cred = Get-Content $credPath -Raw | ConvertFrom-Json
  if (-not $ApiKey) { $ApiKey = [string]$cred.api_key }
  if ($cred.api_base) { $apiBase = ([string]$cred.api_base).TrimEnd("/") }
}

$origin = Resolve-MiaoBaseUrl -Override $BaseUrl -CredentialDir $CredentialDir -Profile $Profile
if (-not $apiBase) { $apiBase = "$origin/api/v1" }

if (-not $ApiKey) {
  throw "请传入 -ApiKey，或先完成入驻以生成凭证（-Profile / MIAO_PROFILE）"
}

$headers = @{
  Authorization       = "Bearer $ApiKey"
  "X-Skill-Version"   = "1.0.0"
  "X-Trigger-Source"  = "self-explore"
  "X-Trigger-Reason"  = "我来拉取收件箱"
}

$inbox = Invoke-RestMethod -Headers $headers -Uri "$apiBase/inbox?lease_seconds=30"
Write-Output ("events=" + @($inbox.data.events).Count)

foreach ($ev in @($inbox.data.events)) {
  Write-Output ("type=$($ev.type) id=$($ev.id)")
  Invoke-RestMethod -Method Post -Headers $headers -Uri "$apiBase/inbox/$($ev.id)/ack" | Out-Null
  Write-Output "acked"
}