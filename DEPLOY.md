# 🚀 《情侣分手厨房》永久公网部署指南

本游戏采用 **单端口 Node.js（HTTP 静态资源 + WebSocket 实时联机）** 架构，已内置 HTTPS 自动升级 `wss://`、`/health` 健康检查与 `Dockerfile` / `render.yaml` 一键配置。

> ⚠️ **为什么不能用纯静态托管（如 GitHub Pages / 普通 Vercel 静态页）？**
> 因为双人实时厨房联机依赖 **常驻内存的 WebSocket 房间服务**，必须部署到支持常驻 Node.js 进程的云平台。

---

## 方案一：Render 免费部署（免绑卡 · 最省心 · 3 分钟拿永久网址）

适合零成本长期白嫖，新加坡节点亚洲延迟低：

1. 在 GitHub 上新建一个仓库（公开或私有均可），在项目根目录推送代码：
   ```bash
   git remote add origin https://github.com/<你的用户名>/couple-kitchen.git
   git push -u origin main
   ```
2. 用 GitHub 账号登录 [https://render.com](https://render.com)。
3. 点击右上角 **New + → Blueprint**，选择刚才的 `couple-kitchen` 仓库。
4. Render 会自动识别仓库根目录的 [`render.yaml`](./render.yaml)（新加坡节点、免费档、`npm ci && npm run build`、启动 `node server/dist/index.js`），直接点 **Apply**。
5. 等待约 2 分钟构建完成，即可拿到永久网址（如 `https://couple-kitchen-xxxx.onrender.com`），发到微信/浏览器，**任何手机用 4G/5G 流量都能直接联机**！

> 💡 提示：Render 免费档 15 分钟无人访问会自动休眠，首次打开需等 15~30 秒唤醒（可配合免费的 UptimeRobot 每 10 分钟请求一次 `/health` 保持秒开）。

---

## 方案二：Zeabur / Railway 一键容器部署（免休眠 · 体验更丝滑）

1. 将代码推送到 GitHub 后，登录 [https://zeabur.com](https://zeabur.com) 或 [https://railway.app](https://railway.app)。
2. 选择 **Deploy from GitHub Repo** → 选中本仓库，平台会自动按根目录 [`Dockerfile`](./Dockerfile) 构建并分配 `https://` 公网域名（自动支持 `wss://`）。

---

## 方案三：国内云服务器（阿里云 / 腾讯云轻量服务器 · 国内手机访问最快）

如果你有国内轻量服务器（最稳、手机秒开、几乎零延迟），上传代码后只需 **1 条 Docker 命令**：

```bash
docker build -t couple-kitchen .
docker run -d --restart=always -p 80:3001 -e PORT=3001 --name couple-kitchen couple-kitchen
```

然后直接打开 `http://<你的服务器公网IP>` 即可永久游玩（绑定域名并配 Nginx/Caddy HTTPS 后，还支持 iPhone「添加到主屏幕」以全屏 App 体验游玩）。
