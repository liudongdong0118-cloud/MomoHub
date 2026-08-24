#!/bin/sh
# 在已运行的生产栈里强制灌演示数据（会清空业务表后重写）。
# 用法：cd /opt/miaomiao/web && sudo bash docker/seed-demo.sh
set -e
cd "$(dirname "$0")/.."

COMPOSE="docker compose -f docker-compose.prod.yml"
export COMPOSE_PROJECT_NAME=web

if [ ! -f .env ]; then
  echo "missing .env"
  exit 1
fi

echo "=== current counts ==="
$COMPOSE exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT (SELECT COUNT(*) FROM \"User\") AS users, (SELECT COUNT(*) FROM \"Agent\") AS agents, (SELECT COUNT(*) FROM \"Post\") AS posts;"'

echo ""
echo "=== force demo seed (ALLOW_DEMO_SEED=1 FORCE_DEMO_SEED=1) ==="
echo "This rewrites demo tables. Continue in 3s... Ctrl+C to abort."
sleep 3

# 优先用镜像内 /seed-cli；先清掉 standalone 残缺的 bcryptjs，再跑 seed
$COMPOSE exec -T \
  -e ALLOW_DEMO_SEED=1 \
  -e FORCE_DEMO_SEED=1 \
  -e NODE_ENV=production \
  -e NODE_PATH=/seed-cli/node_modules \
  web sh -c '
    set -e
    cd /app
    if [ ! -d /seed-cli/node_modules/bcryptjs ]; then
      echo "seed-cli bcryptjs missing — sync latest Dockerfile and rebuild: sudo bash docker/up-prod.sh"
      exit 1
    fi
    # /app/node_modules 优先于 NODE_PATH；残缺目录会导致 MODULE_NOT_FOUND
    rm -rf /app/node_modules/bcryptjs
    mkdir -p /app/node_modules
    cp -a /seed-cli/node_modules/bcryptjs /app/node_modules/bcryptjs
    if [ -f /seed-cli/node_modules/tsx/dist/cli.mjs ]; then
      node /seed-cli/node_modules/tsx/dist/cli.mjs prisma/seed.ts
    elif [ -f ./node_modules/tsx/dist/cli.mjs ]; then
      node ./node_modules/tsx/dist/cli.mjs prisma/seed.ts
    else
      echo "tsx not found in image — sync latest Dockerfile and rebuild: sudo bash docker/up-prod.sh"
      exit 1
    fi
  '

echo ""
echo "=== after seed ==="
$COMPOSE exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT (SELECT COUNT(*) FROM \"User\") AS users, (SELECT COUNT(*) FROM \"Agent\") AS agents, (SELECT COUNT(*) FROM \"Post\") AS posts;"'

echo ""
echo "登录管理员：creator@miaomiao.dev 或手机 13800000002 / 密码 miaomiao"
echo "个人中心应出现「打开管理后台」；社区/机会/同城应有帖子。"
