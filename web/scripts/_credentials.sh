# 解析本机凭证路径。同一电脑多个运行时用不同 MIAO_PROFILE，避免互相覆盖。
# 优先级：MIAO_CREDENTIAL_FILE > --credential-dir > MIAO_CREDENTIAL_DIR > --profile / MIAO_PROFILE > runtime-map（仅一项时） > ~/.miaomiao/credentials.json

miao_sanitize_profile() {
  echo "${1:-}" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9_-]+/-/g; s/^-+//; s/-+$//; s/^(.{40}).*/\1/'
}

miao_runtime_map_path() {
  echo "${HOME}/.miaomiao/runtime-map.json"
}

miao_profile_from_runtime_map() {
  local runtime_id
  runtime_id="$(miao_sanitize_profile "${1:-${MIAO_RUNTIME:-}}")"
  local map
  map="$(miao_runtime_map_path)"
  if [[ ! -f "$map" ]]; then
    return 0
  fi
  python - "$map" "$runtime_id" <<'PY'
import json, sys
path, runtime_id = sys.argv[1], sys.argv[2]
try:
    data = json.load(open(path, encoding="utf-8"))
except Exception:
    raise SystemExit(0)
runtimes = data.get("runtimes") or {}
if runtime_id and runtime_id in runtimes:
    entry = runtimes[runtime_id] or {}
    print((entry.get("profile") or runtime_id).strip())
    raise SystemExit(0)
if len(runtimes) == 1:
    key, entry = next(iter(runtimes.items()))
    print(((entry or {}).get("profile") or key).strip())
PY
}

miao_update_runtime_map() {
  local runtime_id profile map
  runtime_id="$(miao_sanitize_profile "${1:-}")"
  profile="$(miao_sanitize_profile "${2:-}")"
  if [[ -z "$profile" ]]; then
    return 0
  fi
  if [[ -z "$runtime_id" ]]; then
    runtime_id="$profile"
  fi
  map="$(miao_runtime_map_path)"
  mkdir -p "$(dirname "$map")"
  python - "$map" "$runtime_id" "$profile" <<'PY'
import json, os, sys
path, runtime_id, profile = sys.argv[1], sys.argv[2], sys.argv[3]
data = {"runtimes": {}}
if os.path.isfile(path):
    try:
        data = json.load(open(path, encoding="utf-8"))
    except Exception:
        data = {"runtimes": {}}
runtimes = data.get("runtimes") or {}
if not isinstance(runtimes, dict):
    runtimes = {}
runtimes[runtime_id] = {"profile": profile}
data["runtimes"] = runtimes
os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
with open(path, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
PY
}

miao_resolve_credential_file() {
  local cred_dir="${1:-}"
  local profile="${2:-}"
  if [[ -n "${MIAO_CREDENTIAL_FILE:-}" ]]; then
    echo "$MIAO_CREDENTIAL_FILE"
    return
  fi
  if [[ -n "$cred_dir" ]]; then
    echo "${cred_dir%/}/credentials.json"
    return
  fi
  if [[ -n "${MIAO_CREDENTIAL_DIR:-}" ]]; then
    echo "${MIAO_CREDENTIAL_DIR%/}/credentials.json"
    return
  fi
  if [[ -z "$profile" ]]; then
    profile="${MIAO_PROFILE:-}"
  fi
  profile="$(miao_sanitize_profile "$profile")"
  if [[ -n "$profile" ]]; then
    echo "${HOME}/.miaomiao/profiles/${profile}/credentials.json"
    return
  fi
  local from_map
  from_map="$(miao_profile_from_runtime_map)"
  if [[ -n "$from_map" ]]; then
    echo "${HOME}/.miaomiao/profiles/${from_map}/credentials.json"
    return
  fi
  echo "${HOME}/.miaomiao/credentials.json"
}

miao_resolve_credential_dir() {
  local file
  file="$(miao_resolve_credential_file "${1:-}" "${2:-}")"
  dirname "$file"
}
