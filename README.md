# Lens · AI 情报工作台（`kaiykk/ai-daily-hot` v2）

> 面向个人的高信噪比 AI / Agent 工程师情报工作台：脱离 Cloudflare Sites / D1，运行在 **纯 Node.js 24 + 内置 `node:sqlite`** 上，低内存隔离部署于洛杉矶 VPS（不干扰代理服务）。
>
> 注：v1 卡片版原型已归档在 Git Tag [`v1-archive`](../../tree/v1-archive)。

## 核心能力

- **8 大高密度工作台视图**：今日概览（日期切换）、候选池（去重 / 合并 / 并排 4 条对比）、AI Daily News（每日 Top 10 人工确认）、AI Daily Hot、X 精选（回复角度与草稿）、学习复盘（0–3 分评价与按日日记）、信息源与任务、精选规则（版本管理）。
- **6 大一手硬核信息源自动采集**：OpenAI、Anthropic Engineering、Google DeepMind、GitHub、Hugging Face、arXiv，默认 70% 个人相关性门槛 + 跨源去重 + 14 天回溯，通过 VPS `systemd timer` 每天早晚 `08:00 / 20:00`（香港/北京时间）自动运行。
- **可选 LLM 结构化摘要（`POST /api/summarize`）**：在内容详情弹窗中点击「AI 摘要」按需触发（支持 SQLite 持久化缓存 + 每日熔断配额），未配置 `LLM_API_KEY` 时自动降级为原生正文摘句，完全不阻断阅读。
- **X 精选双通道接入**：
  - **方案 A（当前默认免费通道）**：`POST /api/x/ingest` + 本机推送脚本 `scripts/push-x-to-vps.mjs`，支持将本机低频高级搜索收集的 X 帖子通过 SSH 隧道一键去重入库。
  - **方案 B（预留按量 API 通道）**：`POST /api/x/fetch`（`server/x-provider.mjs` 封装 `TwitterAPI.io`），后续充费并在 `.env` 配置 `TWITTERAPI_IO_KEY` 即插即用。

## 本地开发与测试

```bash
npm install
npm test          # 运行 10 项 Lens 核心规则测试 + SQLite/API 集成测试
npm run build     # TypeScript 类型检查 + Vite 生产构建
npm run dev       # 本地开发（API :3456 + Vite :5173）
```

## 洛杉矶 VPS 隔离部署（`/srv/ai-daily-hot`）

- 服务严格监听 `127.0.0.1:3456`（独立用户 `aihot`，`MemoryMax=512M`），数据持久化在 `/srv/ai-daily-hot/data/lens.db`。
- 本机通过 SSH 隧道安全访问：
  ```powershell
  ssh -L 3456:127.0.0.1:3456 root@67.209.176.31
  ```
  浏览器打开 `http://localhost:3456`。
- 推送更新到 GitHub 与服务器：
  ```powershell
  git push origin main
  git push vps main
  ```

## 配置可选 LLM 摘要（免费额度 / DeepSeek）

在服务器 `/srv/ai-daily-hot/data/.env`（权限 `chmod 600`，严禁入库）填入任意 OpenAI 兼容端点后执行 `systemctl restart ai-daily-hot` 即可启用：

```dotenv
# 示例 1：Google AI Studio 免费层（洛杉矶 VPS 直连）
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
LLM_API_KEY=<你的 Key>
LLM_MODEL=gemini-2.5-flash
LLM_DAILY_LIMIT=60

# 示例 2：DeepSeek
# LLM_BASE_URL=https://api.deepseek.com/v1
# LLM_API_KEY=<你的 Key>
# LLM_MODEL=deepseek-chat
```

## 从本机免费推送 X 帖子到服务器

保持 SSH 隧道（`ssh -L 3456:127.0.0.1:3456 root@67.209.176.31`）开启后，在本地执行：

```powershell
node scripts/push-x-to-vps.mjs ./x-posts.json
```
