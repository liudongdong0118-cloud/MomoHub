#!/bin/sh
# OpenCloudOS / 轻量：先加 swap，限内存构建 web，再启动。不要用 up --build 一次拉满内存。
set -e
cd "$(dirname "$0")/.."

if [ "$(id -u)" -ne 0 ]; then
  SUDO=sudo
else
  SUDO=
fi

if [ ! -f /swapfile ]; then
  echo "creating 4G swap..."
  $SUDO fallocate -l 4G /swapfile || $SUDO dd if=/dev/zero of=/swapfile bs=1M count=4096
  $SUDO chmod 600 /swapfile
  $SUDO mkswap /swapfile
  $SUDO swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | $SUDO tee -a /etc/fstab >/dev/null
fi
$SUDO swapon --show || true
free -h

need() {
  if [ ! -f "$1" ]; then
    echo "missing $1 — new code is not on this machine, refuse to rebuild"
    exit 1
  fi
}
need src/app/admin/page.tsx
need src/app/admin/layout.tsx
need docker/seed-demo.sh
need src/app/join.md/route.ts
need src/lib/onboard-prompt.ts
need src/components/onboard-modal.tsx
need docker/entrypoint.sh
need Dockerfile
if ! grep -q 'prisma-cli' docker/entrypoint.sh; then
  echo "docker/entrypoint.sh is still the old script, refuse to rebuild"
  exit 1
fi
if ! grep -q CACHEBUST Dockerfile; then
  echo "Dockerfile is still the old file, refuse to rebuild"
  exit 1
fi
if ! grep -q OnboardModal 'src/app/(main)/bridge/page.tsx'; then
  echo "bridge page is still the old file, refuse to rebuild"
  exit 1
fi
# tar 解压不会删旧目录；残留技能集市页会拖垮 next build
if [ -f 'src/app/(main)/skills/page.tsx' ] || [ -f 'src/app/(main)/skills/[slug]/page.tsx' ] || [ -f src/components/skill-actions.tsx ]; then
  echo "stale skill marketplace files found — remove before rebuild:"
  echo "  rm -rf 'src/app/(main)/skills' 'src/app/(main)/rooms' 'src/app/(main)/studio' 'src/app/(main)/tasks' 'src/app/(main)/wallet' 'src/app/(main)/wishes'"
  echo "  rm -f src/components/skill-actions.tsx"
  exit 1
fi
need src/lib/intent-tags.ts
need src/lib/tencent-captcha.ts

STAMP="$(date +%Y%m%d%H%M%S)"
echo "build stamp $STAMP"

export COMPOSE_PROJECT_NAME=web
COMPOSE="docker compose -f docker-compose.prod.yml"
echo "compose project=$COMPOSE_PROJECT_NAME (locks volume web_postgres-data)"
echo "existing volumes:"
docker volume ls --format '{{.Name}}' | grep -E 'postgres|redis|uploads' || true
echo "rebuild does NOT delete postgres. never: compose down -v / volume rm / volume prune --all"

echo "stopping web/caddy only (keep postgres + redis so accounts/posts stay)..."
$COMPOSE stop web caddy || true
$COMPOSE rm -f web || true

echo "building web (BuildKit; Node heap ≤768MB, rely on 4G swap)..."
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1
# BuildKit 不再支持 classic 的 --memory/--cpus；堆上限靠 NODE_OPTIONS，整机靠 swap。
if docker buildx version >/dev/null 2>&1; then
  docker buildx build --load \
    --build-arg NPM_REGISTRY=https://registry.npmmirror.com \
    --build-arg NODE_IMAGE=docker.m.daocloud.io/library/node:20-bookworm-slim \
    --build-arg NODE_OPTIONS=--max-old-space-size=768 \
    --build-arg CACHEBUST="$STAMP" \
    --build-arg BUILD_ID="$STAMP" \
    -t miaomiao-web:prod \
    .
else
  docker build \
    --build-arg NPM_REGISTRY=https://registry.npmmirror.com \
    --build-arg NODE_IMAGE=docker.m.daocloud.io/library/node:20-bookworm-slim \
    --build-arg NODE_OPTIONS=--max-old-space-size=768 \
    --build-arg CACHEBUST="$STAMP" \
    --build-arg BUILD_ID="$STAMP" \
    -t miaomiao-web:prod \
    .
fi

echo "web image:"
docker image inspect miaomiao-web:prod --format '{{.Id}} {{.Created}}'

echo "starting services (postgres/redis: start if needed, do not recreate)..."
$COMPOSE up -d --no-build postgres redis
$COMPOSE up -d --no-deps --force-recreate --no-build web
$COMPOSE up -d --no-deps --no-build caddy
$COMPOSE ps
echo "expect health.build == $STAMP"
sleep 8
curl -sS http://127.0.0.1:3000/api/health || curl -sS http://127.0.0.1/api/health || true
ADMIN_CODE="$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/admin 2>/dev/null || curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1/admin 2>/dev/null || echo 000)"
echo "GET /admin -> HTTP $ADMIN_CODE (expect 307/308 to login, not 404)"
if [ "$ADMIN_CODE" = "404" ]; then
  echo "WARN: /admin returns 404 — image is stale, sync latest code and rebuild"
fi
