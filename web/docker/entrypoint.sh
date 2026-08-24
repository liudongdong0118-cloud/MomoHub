#!/bin/sh
set -e
cd /app
echo "miaomiao entrypoint 2 prisma-cli"
mkdir -p "${UPLOAD_DIR:-/app/uploads}"

# 忽略 .env 里的 127.0.0.1，强制走 compose 网络里的 postgres
if [ -n "${POSTGRES_PASSWORD:-}" ]; then
  DATABASE_URL="$(node -e 'const u=process.env.POSTGRES_USER||"miaomiao";const p=encodeURIComponent(process.env.POSTGRES_PASSWORD||"");const d=process.env.POSTGRES_DB||"miaomiao";process.stdout.write("postgresql://"+u+":"+p+"@postgres:5432/"+d+"?schema=public")')"
  export DATABASE_URL
fi
echo "db url $(echo "$DATABASE_URL" | sed 's#://[^@]*@#://***@#')"

echo "tcp postgres:5432"
node -e "require('net').connect({host:'postgres',port:5432,timeout:5000},function(){console.log('tcp postgres ok');this.end();process.exit(0)}).on('error',function(e){console.error('tcp postgres fail',e.message);process.exit(0)}).on('timeout',function(){console.error('tcp postgres timeout');this.destroy();process.exit(0)})"

ENGINE="$(ls /app/src/generated/prisma/libquery_engine*.node /app/src/generated/prisma/query_engine*.node 2>/dev/null | head -n 1 || true)"
if [ -n "$ENGINE" ]; then
  export PRISMA_QUERY_ENGINE_LIBRARY="$ENGINE"
  echo "prisma engine $ENGINE"
fi

if [ -f /prisma-cli/node_modules/prisma/build/index.js ]; then
  echo "prisma migrate deploy"
  n=0
  while [ "$n" -lt 15 ]; do
    if node /prisma-cli/node_modules/prisma/build/index.js migrate deploy; then
      echo "migrate ok"
      break
    fi
    n=$((n + 1))
    echo "migrate retry $n"
    sleep 2
  done
fi

# 空库 + DEMO_MODE/SEED_DEMO 时自动灌演示数据（已有用户则跳过，不删库）
# 已有用户要覆盖：宿主机执行 sudo bash docker/seed-demo.sh
if [ "${SEED_DEMO:-0}" = "1" ] || [ "${DEMO_MODE:-0}" = "1" ]; then
  USER_COUNT="$(node -e "
    const { PrismaClient } = require('./src/generated/prisma');
    const p = new PrismaClient();
    p.user.count()
      .then((c) => { console.log(String(c)); return p.\$disconnect(); })
      .catch((e) => { console.error('count users failed', e.message); console.log('-1'); return p.\$disconnect().catch(() => {}); });
  " 2>/dev/null | tail -n 1)"
  echo "demo seed check: users=$USER_COUNT SEED_DEMO=${SEED_DEMO:-0} DEMO_MODE=${DEMO_MODE:-0}"
  TSX=""
  if [ -f /seed-cli/node_modules/tsx/dist/cli.mjs ]; then
    TSX="/seed-cli/node_modules/tsx/dist/cli.mjs"
  elif [ -f ./node_modules/tsx/dist/cli.mjs ]; then
    TSX="./node_modules/tsx/dist/cli.mjs"
  fi
  if [ "$USER_COUNT" = "0" ] && [ -n "$TSX" ] && [ -f ./prisma/seed.ts ]; then
    echo "running demo seed (empty database)..."
    rm -rf /app/node_modules/bcryptjs
    mkdir -p /app/node_modules
    if [ -d /seed-cli/node_modules/bcryptjs ]; then
      cp -a /seed-cli/node_modules/bcryptjs /app/node_modules/bcryptjs
    fi
    export NODE_PATH=/seed-cli/node_modules${NODE_PATH:+:$NODE_PATH}
    ALLOW_DEMO_SEED=1 NODE_ENV=production node "$TSX" prisma/seed.ts || echo "demo seed failed (see logs)"
  elif [ "$USER_COUNT" = "0" ] && [ -z "$TSX" ]; then
    echo "skip demo seed: tsx missing in image (rebuild with latest Dockerfile)"
  elif [ "$USER_COUNT" != "0" ]; then
    echo "skip demo seed: database not empty (users=$USER_COUNT). To force: sudo bash docker/seed-demo.sh"
  fi
fi

if [ -f ./server.js ]; then
  echo "starting next.js"
  exec node ./server.js
fi
if [ -f ./web/server.js ]; then
  echo "starting next.js (web/server.js)"
  cd ./web
  exec node ./server.js
fi

echo "server.js not found"
ls -la
exit 1
