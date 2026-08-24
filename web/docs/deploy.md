# Docker 部署

用 Docker Compose 拉起 **web + PostgreSQL + Redis + Caddy**（80/443）。不要把 `5432` / `6379` 暴露到公网。

## 机器建议

| 项 | 建议 |
|---|---|
| 规格 | 2 核 4 GB 内存，系统盘 ≥ 40 GB |
| 防火墙 | 放行 22、80、443；关闭 3000 / 5432 / 6379 |
| 小内存 | 2 GB 机先加 4G swap，且不要用 `docker compose up --build` |

## 1. 安装 Docker

Ubuntu 示例：

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
```

RHEL / OpenCloudOS 等可用各发行版的 `docker-ce` + `docker-compose-plugin`。确认：

```bash
docker compose version
```

## 2. 放置代码

```bash
sudo mkdir -p /opt/miaomiao
sudo chown "$USER:$USER" /opt/miaomiao
# git clone 或 rsync 本仓库到 /opt/miaomiao
cd /opt/miaomiao/web
```

## 3. 环境变量

```bash
cp docker/prod.env.example .env
# 编辑 .env
```

必改：

- `POSTGRES_PASSWORD`：数据库口令（字母数字，避免弄坏 URL）
- `SESSION_SECRET`：≥16 位随机串
- `APP_URL`：对外根地址，如 `https://example.com`（无尾斜杠）
- `APP_DOMAIN`：同上域名；仅 IP 访问时用 `:80`，且 `APP_URL=http://公网IP`
- `DEMO_MODE=0`
- 备案与联系信息：`SITE_OPERATOR`、`SITE_ICP`、`SITE_CONTACT_EMAIL`
- 可选：腾讯云验证码、`SEED_DEMO=1`（**仅空库**首次启动灌演示数据）

`DATABASE_URL` / `REDIS_URL` 保持指向容器主机名 `postgres`、`redis`。

媒体：不配 `S3_*` / `COS_*` / `OSS_*` 时写入 Docker 卷；配齐后走对象存储。

**已有 Postgres 数据卷后不要改 `POSTGRES_PASSWORD`，更不要删卷。**

## 4. 启动

不要用 `docker compose up --build`（边构建边起库，小内存易卡死）。使用脚本：

```bash
cd /opt/miaomiao/web
sudo bash docker/up-prod.sh
curl -fsS http://127.0.0.1/api/health
# 期望 {"ok":true,"db":"up","redis":"up"}
```

`/admin` 未登录应 **307/308 跳转登录**，不应是 404。

## 5. 域名与 HTTPS

1. DNS A 记录指向服务器  
2. `.env`：`APP_URL=https://你的域名`，`APP_DOMAIN=你的域名`  
3. 重建 web + caddy（**不要** `down -v`）：

```bash
cd /opt/miaomiao/web
docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate --no-build web caddy
```

Caddy 会按 `APP_DOMAIN` 申请 Let's Encrypt（需 80 可达）。

## 6. 更新

同步最新代码到服务器后：

```bash
cd /opt/miaomiao/web
sudo bash docker/up-prod.sh
```

账号与帖子在卷 `web_postgres-data` 中，重建镜像**不会**清库。

## 7. 演示数据（可选）

空库且 `SEED_DEMO=1` 时，容器启动会自动 seed。库里已有用户时需强制：

```bash
sudo bash docker/seed-demo.sh
```

会重写业务表。本地开发用 `npm run db:seed`（见仓库根 README）。

## 禁止

- `docker compose ... down -v`
- `docker volume rm web_postgres-data` / `docker volume prune`
- 在含真实用户的生产库随意 `FORCE_DEMO_SEED`

## 运维备忘

```bash
# 日志
docker compose -f docker-compose.prod.yml logs -f web

# 计数
docker compose -f docker-compose.prod.yml exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT COUNT(*) FROM \"User\";"'

# 备份
docker compose -f docker-compose.prod.yml exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > miaomiao-$(date +%F).sql.gz
```

## 架构

```
Internet --:80/:443--> Caddy --> web:3000
                         |
                         +--> postgres:5432  (仅容器网络)
                         +--> redis:6379     (仅容器网络)
```
