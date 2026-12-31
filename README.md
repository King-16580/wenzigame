# 墨墨识字岛

面向一年级小朋友的语文识字闯关游戏（统编版一年级上册），原生 HTML / CSS / JS，加一个零第三方依赖的 Node.js 账号与进度同步服务。

## 本地运行

需要 Node.js 20+：

```bash
npm start
```

打开 <http://localhost:5173>。账号数据默认写入项目下的 `data/accounts.json`，可用 `DATA_DIR` 环境变量指定其他目录。

也可以直接双击 `index.html` 游玩（仅本机保存进度，登录与云同步不可用）。

## 自动部署到 ECS

推送到 `main` 分支后，GitHub Actions 会自动执行 `.github/workflows/deploy.yml`；也可以在仓库的 Actions 页面手动触发 `workflow_dispatch`。

部署流程：

1. `npm run check` 做语法检查；
2. 构建 Docker 镜像并推送到阿里云 ACR：`momogame/wenzi_game:<commit 短 SHA>` 与 `:latest`；
3. 通过 SSH 登录 ECS，拉取新镜像；
4. 接管 ECS 上监听 `5173` 端口的旧容器，复用或迁移其 `/app/data` 账号数据到命名卷 `momo-wenzi-data`；
5. 启动新容器 `momo-wenzi` 并请求 `http://127.0.0.1:5173/api/health` 做健康检查；检查失败会自动回滚到旧容器。

### 仓库 Secrets

在 GitHub 仓库 **Settings → Secrets and variables → Actions → Secrets** 中添加：

| Secret | 必填 | 说明 |
| --- | --- | --- |
| `ACR_USERNAME` | 是 | 阿里云容器镜像服务（ACR）登录用户名 |
| `ACR_PASSWORD` | 是 | 阿里云 ACR 登录密码 |
| `ECS_SSH_KEY` | 是 | ECS 部署用 SSH 私钥全文（OpenSSH / PEM 格式） |
| `ECS_USER` | 否 | ECS SSH 用户名，默认 `root` |
| `ECS_KNOWN_HOSTS` | 否 | 可选，固定 ECS 主机指纹（`known_hosts` 内容）；不填则每次部署时用 `ssh-keyscan` 获取 |

### 仓库 Variables

在 **Settings → Secrets and variables → Actions → Variables** 中可选配置：

| Variable | 默认值 | 说明 |
| --- | --- | --- |
| `ECS_HOST` | `120.77.8.24` | ECS 公网 IP / 主机名 |
| `ECS_SSH_PORT` | `22` | ECS SSH 端口 |
| `ECS_APP_PORT` | `5173` | 宿主机对外提供游戏的端口（映射到容器内 5173） |
| `ECS_CONTAINER_NAME` | `momo-wenzi` | 部署后的容器名 |

### ECS 准备

- 已安装 Docker，SSH 用户有执行 `docker` 的权限（`root` 或已加入 `docker` 组）；
- 安全组放行 SSH 端口和游戏端口（默认 `5173`）；
- 生成并配置部署公钥（在本地电脑执行）：

```bash
ssh-keygen -t ed25519 -f ~/.ssh/wenzi_deploy -N ""
# 将公钥追加到 ECS 的 authorized_keys
ssh-copy-id -i ~/.ssh/wenzi_deploy.pub root@120.77.8.24
```

把 `~/.ssh/wenzi_deploy` 的完整内容填到 `ECS_SSH_KEY`。

首次部署会自动识别当前占用 `5173` 端口的旧容器并迁移其账号数据，已有账号和闯关记录不会丢失；之后每次部署复用同一个命名卷 `momo-wenzi-data`。
