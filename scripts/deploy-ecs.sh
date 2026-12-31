#!/usr/bin/env bash
# 在 ECS 上执行：拉取新镜像 → 保留/迁移账号数据 → 替换容器 → 健康检查（失败自动回滚）
# 用法：bash deploy-ecs.sh <镜像:tag> [容器名] [宿主机端口]
set -Eeuo pipefail

IMAGE="${1:?用法: deploy-ecs.sh <image:tag> [container-name] [host-port]}"
CONTAINER_NAME="${2:-momo-wenzi}"
HOST_PORT="${3:-5173}"
APP_PORT="${APP_PORT:-5173}"
DATA_VOLUME="${DATA_VOLUME:-momo-wenzi-data}"
ROLLBACK_NAME="${CONTAINER_NAME}-rollback"
HEALTH_URL="http://127.0.0.1:${HOST_PORT}/api/health"

log() { printf '[deploy] %s\n' "$*"; }
fail() { printf '[deploy] ERROR: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || fail "未找到 docker 命令"
docker info >/dev/null 2>&1 || fail "无法访问 Docker 守护进程（请确认 SSH 用户有 docker 权限）"

log "拉取镜像：$IMAGE"
docker pull "$IMAGE" >/dev/null

# ---------------------------------------------------------------------------
# 1. 找到当前正在提供服务的旧容器（优先按容器名，其次按 5173 端口占用）
# ---------------------------------------------------------------------------
OLD=""
if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
  OLD="$CONTAINER_NAME"
else
  OLD="$(docker ps --filter "publish=${HOST_PORT}" --format '{{.Names}}' | head -n 1 || true)"
  # 兜底：旧容器可能使用 host 网络或其它端口映射，按镜像仓库名再找一次
  if [ -z "$OLD" ]; then
    OLD="$(docker ps --format '{{.Names}}\t{{.Image}}' \
      | awk -v repo="${IMAGE%:*}" 'index($2, repo ":") == 1 { print $1; exit }' || true)"
  fi
  if [ -z "$OLD" ] && docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
    OLD="$CONTAINER_NAME"
  fi
fi
log "旧容器：${OLD:-<无>}"

# 如果旧容器挂载的是命名卷，直接复用该卷，数据原地保留
if [ -n "$OLD" ]; then
  OLD_MOUNT_TYPE="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Type}}{{end}}{{end}}' "$OLD" 2>/dev/null || true)"
  OLD_VOLUME_NAME="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{if eq .Type "volume"}}{{.Name}}{{end}}{{end}}{{end}}' "$OLD" 2>/dev/null || true)"
  if [ "$OLD_MOUNT_TYPE" = "volume" ] && [ -n "$OLD_VOLUME_NAME" ]; then
    DATA_VOLUME="$OLD_VOLUME_NAME"
    log "复用旧数据卷：$DATA_VOLUME"
  fi
fi

volume_has_accounts() {
  docker run --rm --user 0:0 -v "${DATA_VOLUME}:/data" --entrypoint sh "$IMAGE" \
    -c 'test -s /data/accounts.json' >/dev/null 2>&1
}

# ---------------------------------------------------------------------------
# 2. 首次接管旧容器时，把旧容器 /app/data 中的账号数据迁移到命名卷
# ---------------------------------------------------------------------------
if [ -n "$OLD" ] && ! volume_has_accounts; then
  log "检查旧容器中的账号数据：$OLD:/app/data"
  TMP_TAR="$(mktemp)"
  if docker cp "$OLD:/app/data/." - >"$TMP_TAR" 2>/dev/null && [ -s "$TMP_TAR" ]; then
    log "迁移旧账号数据到数据卷 $DATA_VOLUME ..."
    docker run --rm --user 0:0 -i -v "${DATA_VOLUME}:/data" --entrypoint sh "$IMAGE" \
      -c 'tar -xf - -C /data && chown -R 1000:1000 /data' <"$TMP_TAR" \
      || { rm -f "$TMP_TAR"; fail "旧账号数据迁移失败，已保留旧容器，未做变更"; }
    log "账号数据迁移完成"
  else
    log "旧容器没有可迁移的数据，跳过迁移"
  fi
  rm -f "$TMP_TAR"
fi

# ---------------------------------------------------------------------------
# 3. 停掉旧容器（同名容器先改名为回滚备份，便于失败时恢复）
# ---------------------------------------------------------------------------
if [ -n "$OLD" ]; then
  log "停止旧容器：$OLD"
  docker stop "$OLD" >/dev/null
  if [ "$OLD" = "$CONTAINER_NAME" ]; then
    docker rm -f "$ROLLBACK_NAME" >/dev/null 2>&1 || true
    docker rename "$OLD" "$ROLLBACK_NAME"
  fi
fi

rollback() {
  local reason="$1"
  log "$reason"
  log "正在回滚到旧容器 ..."
  docker logs --tail 80 "$CONTAINER_NAME" 2>&1 || true
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  if [ -n "$OLD" ]; then
    if [ "$OLD" = "$CONTAINER_NAME" ]; then
      docker rename "$ROLLBACK_NAME" "$CONTAINER_NAME" >/dev/null 2>&1 || true
      docker start "$CONTAINER_NAME" >/dev/null 2>&1 || true
    else
      docker start "$OLD" >/dev/null 2>&1 || true
    fi
    log "已恢复旧容器：$OLD"
  fi
  exit 1
}

# ---------------------------------------------------------------------------
# 4. 启动新容器
# ---------------------------------------------------------------------------
log "启动新容器：$CONTAINER_NAME（宿主机端口 $HOST_PORT → 容器端口 $APP_PORT）"
if ! docker run -d \
  --name "$CONTAINER_NAME" \
  --restart unless-stopped \
  -p "${HOST_PORT}:${APP_PORT}" \
  -v "${DATA_VOLUME}:/app/data" \
  -e "PORT=${APP_PORT}" \
  -e "DATA_DIR=/app/data" \
  -e "NO_OPEN=1" \
  --label "momo.wenzi.managed=true" \
  "$IMAGE" >/dev/null; then
  rollback "新容器启动失败"
fi

# ---------------------------------------------------------------------------
# 5. 健康检查（失败自动回滚，避免把线上服务切坏）
# ---------------------------------------------------------------------------
healthy=0
for _ in $(seq 1 30); do
  if command -v curl >/dev/null 2>&1; then
    if curl -fsS --max-time 3 "$HEALTH_URL" 2>/dev/null | grep -q '"ok":true'; then
      healthy=1
      break
    fi
  elif command -v wget >/dev/null 2>&1; then
    if wget -qO- -T 3 "$HEALTH_URL" 2>/dev/null | grep -q '"ok":true'; then
      healthy=1
      break
    fi
  else
    if docker exec "$CONTAINER_NAME" wget -qO- -T 3 "http://127.0.0.1:${APP_PORT}/api/health" 2>/dev/null | grep -q '"ok":true'; then
      healthy=1
      break
    fi
  fi
  if [ "$(docker inspect -f '{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null || echo missing)" != "running" ]; then
    break
  fi
  sleep 2
done

if [ "$healthy" != "1" ]; then
  rollback "健康检查失败：$HEALTH_URL"
fi

# ---------------------------------------------------------------------------
# 6. 部署成功，清理旧容器
# ---------------------------------------------------------------------------
if [ -n "$OLD" ]; then
  if [ "$OLD" = "$CONTAINER_NAME" ]; then
    docker rm -f "$ROLLBACK_NAME" >/dev/null 2>&1 || true
  else
    docker rm -f "$OLD" >/dev/null 2>&1 || true
  fi
fi

log "部署成功：容器 $CONTAINER_NAME 已运行镜像 $IMAGE，数据卷 $DATA_VOLUME"
docker ps --filter "name=^/${CONTAINER_NAME}$" --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
