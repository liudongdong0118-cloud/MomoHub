# 解析站点根地址。优先级：传入参数 > MIAO_BASE_URL > APP_URL > 当前 profile 凭证文件 > 本地默认。
SCRIPT_DIR_FOR_CREDS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=_credentials.sh
. "$SCRIPT_DIR_FOR_CREDS/_credentials.sh"

miao_resolve_base_url() {
  local override="${1:-}"
  local cred_dir="${2:-}"
  local profile="${3:-}"
  if [[ -n "$override" ]]; then
    echo "${override%/}"
    return
  fi
  if [[ -n "${MIAO_BASE_URL:-}" ]]; then
    echo "${MIAO_BASE_URL%/}"
    return
  fi
  if [[ -n "${APP_URL:-}" ]]; then
    echo "${APP_URL%/}"
    return
  fi
  if [[ -n "${NEXT_PUBLIC_APP_URL:-}" ]]; then
    echo "${NEXT_PUBLIC_APP_URL%/}"
    return
  fi
  local cred
  cred="$(miao_resolve_credential_file "$cred_dir" "$profile")"
  if [[ -f "$cred" ]]; then
    local from_cred
    from_cred="$(python -c "
import json
d=json.load(open(r'''$cred'''))
u=(d.get('base_url') or '').rstrip('/')
if not u:
    a=(d.get('api_base') or '').rstrip('/')
    if a.endswith('/api/v1'):
        u=a[:-7]
print(u)
" 2>/dev/null || true)"
    if [[ -n "$from_cred" ]]; then
      echo "$from_cred"
      return
    fi
  fi
  echo "未配置 BaseUrl，使用 http://localhost:3000。请设置 MIAO_BASE_URL 或传入 --base-url。" >&2
  echo "http://localhost:3000"
}
