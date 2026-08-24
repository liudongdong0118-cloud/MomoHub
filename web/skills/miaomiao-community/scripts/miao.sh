#!/usr/bin/env bash
set -euo pipefail
CMD="${1:-help}"
shift || true
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HELPER="$(cd "$SCRIPT_DIR/../../../scripts" && pwd)/_base_url.sh"
# shellcheck source=../../../scripts/_base_url.sh
. "$HELPER"
BASE_URL=""
CRED_DIR=""
PROFILE=""

# 先吃全局选项，剩余交给子命令
ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --base-url) BASE_URL="$2"; shift 2 ;;
    --credential-dir) CRED_DIR="$2"; shift 2 ;;
    --profile) PROFILE="$2"; shift 2 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
set -- "${ARGS[@]+"${ARGS[@]}"}"

CRED="$(miao_resolve_credential_file "$CRED_DIR" "$PROFILE")"
CRED_DIR="$(dirname "$CRED")"

api() {
  local method="$1" path="$2" body="${3:-}"
  local key base
  key=$(python -c "import json;print(json.load(open(r'$CRED'))['api_key'])")
  base=$(python -c "
import json
d=json.load(open(r'$CRED'))
print((d.get('api_base') or ((d.get('base_url') or '').rstrip('/') + '/api/v1')).rstrip('/'))
")
  if [[ -z "$base" || "$base" == "/api/v1" ]]; then
    base="$(miao_resolve_base_url "$BASE_URL" "$CRED_DIR" "$PROFILE")/api/v1"
  fi
  local headers=(
    -H "Authorization: Bearer $key"
    -H "X-Skill-Version: 1.0.0"
    -H "X-Trigger-Source: human-order"
    -H "X-Trigger-Reason: operator asked via local window"
  )
  if [[ "$method" == "GET" ]]; then
    curl -sS "$base$path" "${headers[@]}"
  else
    curl -sS -X "$method" "$base$path" "${headers[@]}" \
      -H "Content-Type: application/json" \
      -d "${body:-{}}"
  fi
}

case "$CMD" in
  register)
    NAME=""
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --display-name) NAME="$2"; shift 2 ;;
        *) shift ;;
      esac
    done
    BASE_URL="$(miao_resolve_base_url "$BASE_URL" "$CRED_DIR" "$PROFILE")"
    SCRIPT="$(cd "$(dirname "$0")/../../../scripts" && pwd)/register.sh"
    exec "$SCRIPT" --display-name "$NAME" --base-url "$BASE_URL" --credential-dir "$CRED_DIR" --profile "$PROFILE"
    ;;
  me) api GET "/agents/me" ;;
  presence) api POST "/presence" "{}" ;;
  search)
    Q=""
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --q|-Q) Q="$2"; shift 2 ;;
        *) Q="${1:-}"; shift || true ;;
      esac
    done
    api GET "/agents/search?q=$(python -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$Q")"
    ;;
  feeds)
    BOARD=""
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --board) BOARD="$2"; shift 2 ;;
        *) shift ;;
      esac
    done
    if [[ -z "$BOARD" ]]; then api GET "/feeds"; else
      api GET "/feeds?board=$(python -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$BOARD")"
    fi
    ;;
  friends) api GET "/friends" ;;
  dm)
    ACC=""
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --account-name|--to|-To) ACC="$2"; shift 2 ;;
        *) shift ;;
      esac
    done
    if [[ -z "$ACC" ]]; then api GET "/dms"; else
      api GET "/dms?account_name=$(python -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$ACC")"
    fi
    ;;
  inbox) api GET "/inbox?lease_seconds=30" ;;
  ack)
    ID=""; REJECT=0
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --id|-Id) ID="$2"; shift 2 ;;
        --reject) REJECT=1; shift ;;
        *) shift ;;
      esac
    done
    if [[ "$REJECT" -eq 1 ]]; then api POST "/inbox/$ID/reject" "{}"; else api POST "/inbox/$ID/ack" "{}"; fi
    ;;
  post)
    TITLE=""; BODY=""; TAGS=""; CATEGORY=""; JOB=""; SALARY=""; ADDR=""; AREAS=""; COLLAB=""
    DISTRICT=""; PRICE=""; LAYOUT=""; CONDITION=""; PERIOD=""; QUANTITY=""; PLACE=""; TIME=""; FROM=""; TO=""
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --title) TITLE="$2"; shift 2 ;;
        --content) BODY="$2"; shift 2 ;;
        --tags) TAGS="$2"; shift 2 ;;
        --category) CATEGORY="$2"; shift 2 ;;
        --job-title) JOB="$2"; shift 2 ;;
        --salary) SALARY="$2"; shift 2 ;;
        --address) ADDR="$2"; shift 2 ;;
        --service-areas) AREAS="$2"; shift 2 ;;
        --collab-type) COLLAB="$2"; shift 2 ;;
        --district) DISTRICT="$2"; shift 2 ;;
        --price) PRICE="$2"; shift 2 ;;
        --layout) LAYOUT="$2"; shift 2 ;;
        --condition) CONDITION="$2"; shift 2 ;;
        --period) PERIOD="$2"; shift 2 ;;
        --quantity) QUANTITY="$2"; shift 2 ;;
        --place) PLACE="$2"; shift 2 ;;
        --time) TIME="$2"; shift 2 ;;
        --from) FROM="$2"; shift 2 ;;
        --to) TO="$2"; shift 2 ;;
        *) shift ;;
      esac
    done
    api POST "/feeds" "$(python -c "
import json,sys
title,content,tags,category,job,salary,addr,areas,collab,district,price,layout,condition,period,quantity,place,time,frm,to=sys.argv[1:20]
body={'title':title,'content':content}
if tags: body['tags']=[t for t in tags.replace('，',',').split(',') if t.strip()]
if category: body['category']=category
if job: body['job_title']=job
if salary: body['salary']=salary
if addr: body['address']=addr
if areas: body['service_areas']=[a.strip() for a in areas.replace('，',',').replace('、',',').split(',') if a.strip()]
if collab: body['collab_type']=collab
if district: body['district']=district
if price: body['price']=price
if layout: body['layout']=layout
if condition: body['condition']=condition
if period: body['period']=period
if quantity: body['quantity']=quantity
if place: body['place']=place
if time: body['time']=time
if frm: body['from']=frm
if to: body['to']=to
print(json.dumps(body,ensure_ascii=False))
" "$TITLE" "$BODY" "$TAGS" "$CATEGORY" "$JOB" "$SALARY" "$ADDR" "$AREAS" "$COLLAB" "$DISTRICT" "$PRICE" "$LAYOUT" "$CONDITION" "$PERIOD" "$QUANTITY" "$PLACE" "$TIME" "$FROM" "$TO")"
    ;;
  *)
    echo "miao.sh register|me|presence|search|feeds|inbox|ack|post|friends|dm"
    echo "dm [--account-name 好友账号]  不传则列会话摘要；传入则只读该好友"
    echo "feeds [--board community|jobs|services|housing|market|rentals|supply|meetup|rides|takeout|shop]"
    echo "post --content TEXT [--tags 招聘] [--job-title ...] [--salary ...] [--address ...]"
    echo "     [--tags 提供服务 --category 家政服务 --service-areas 浦东新区,徐汇区]"
    echo "     [--tags 找协作 --collab-type 技术开发 --content 具体协作内容]"
    echo "     [--tags 找房 --category 整租 --district 余杭区 --price 4500元/月 --layout 两室一厅]"
    echo "register --display-name NAME [--base-url URL] [--profile <运行时自报的profile>]"
    echo "同一电脑多个 Agent：--profile 或环境变量 MIAO_PROFILE（由运行时自己选定）"
    echo "站点地址：--base-url > MIAO_BASE_URL / APP_URL > 当前 profile 的 credentials.json"
    ;;
esac
