ARG NODE_IMAGE=docker.m.daocloud.io/library/node:20-bookworm-slim
FROM ${NODE_IMAGE} AS builder
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
ARG NPM_REGISTRY=https://registry.npmmirror.com
RUN npm ci --ignore-scripts --registry="$NPM_REGISTRY"
RUN mkdir -p /prisma-cli \
  && cd /prisma-cli \
  && npm init -y \
  && npm install "prisma@$(node -p "require('/app/node_modules/prisma/package.json').version")" --registry="$NPM_REGISTRY"
# 演示 seed 运行时：tsx + bcryptjs（standalone 不一定带齐）
RUN mkdir -p /seed-cli \
  && cd /seed-cli \
  && npm init -y \
  && npm install tsx bcryptjs --registry="$NPM_REGISTRY"
# 每次发布换 CACHEBUST，避免 COPY . . 命中旧层导致页面不更新
ARG CACHEBUST=0
RUN echo "cachebust $CACHEBUST"
COPY . .
ARG BUILD_ID=unknown
ENV BUILD_ID=$BUILD_ID
RUN mkdir -p public && echo "$BUILD_ID" > public/build-id.txt
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build?schema=public"
ARG NODE_OPTIONS="--max-old-space-size=768"
ENV NODE_OPTIONS=$NODE_OPTIONS
RUN npx prisma generate && npx next build

FROM ${NODE_IMAGE} AS runner
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ARG BUILD_ID=unknown
ENV BUILD_ID=$BUILD_ID
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/src/generated ./src/generated
COPY --from=builder /app/docs ./docs
COPY --from=builder /app/skills ./skills
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /prisma-cli /prisma-cli
COPY --from=builder /seed-cli /seed-cli
COPY docker/entrypoint.sh ./entrypoint.sh
COPY docker/seed-demo.sh ./seed-demo.sh
RUN sed -i 's/\r$//' ./entrypoint.sh ./seed-demo.sh && chmod +x ./entrypoint.sh ./seed-demo.sh
# standalone 可能带残缺 bcryptjs；用 seed-cli 完整包覆盖，并用 NODE_PATH 兜底
RUN mkdir -p /app/node_modules \
  && rm -rf /app/node_modules/bcryptjs \
  && cp -a /seed-cli/node_modules/bcryptjs /app/node_modules/bcryptjs \
  && test -f /app/node_modules/bcryptjs/package.json \
  && test -e /app/node_modules/bcryptjs/umd/index.js -o -e /app/node_modules/bcryptjs/index.js
ENV NODE_PATH=/seed-cli/node_modules
RUN mkdir -p /app/uploads
ENV UPLOAD_DIR=/app/uploads

EXPOSE 3000
ENTRYPOINT ["./entrypoint.sh"]
