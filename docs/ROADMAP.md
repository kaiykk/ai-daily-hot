# AI Daily Hot 2.0 — 个人 AI 情报系统演进路线图

> 融合依据：ChatGPT 6.2 双向钢人复盘、`KKKKhazix/AIHOT` 架构参考、`adong-ai-daily`（多源情报账本与事实角标溯源）、`aihot.dev`（按日静态归档结构）与《Agent工程师信息源全家桶(阿东私藏版)》。

## 1. 产品定位（仅供个人使用）
两个独立模块，共享底层基础设施与个人 KnowHow：
1. **AI Daily News（每日 Top 10 独立事件）**：相关性拥有一票否决权 → 话题内热度与重要性 → 跨源聚簇去重 → 事实可溯源（`[N001]` 事实源锚点）+ 中英对照 + 按日历史归档。
2. **X Daily Radar（Agent 技术学习与行业社交）**：以 20–30 个重点 Agent 博主 + 5–10 个核心技术主题为中心，通过可插拔 `XProvider`（优先 POC 接入 `TwitterAPI.io`），每日输出：
   - `5–10` 条技术必读（Daily Learning）
   - `3–5` 条高价值回复候选（含讨论角度与草稿，人工完成互动）
   - `1–2` 个原创发帖/引用转发选题

## 2. 洛杉矶 VPS 部署与隔离原则（AlmaLinux 9 · 2GB RAM · 40GB Disk）
- **目录完全隔离**：独立目录 `/srv/ai-daily-hot/{repo.git,app,data,logs}`，不改动系统任何代理服务、80/443 或代理端口。
- **轻量化架构**：保留 Node.js 24 原生 HTTP Server + React/Vite + **SQLite（WAL）** + **每日两次定时 Worker（`08:00` / `18:00`，`systemd timer`）**；暂不引入 PostgreSQL / Redis / Kafka / 微服务。
- **读写分离**：用户访问只读持久化快照，永不同步触发外部抓取或翻译；外部抓取失败绝不覆盖上次有效快照。

## 3. 核心资产先行（KnowHow 优先于代码堆砌）
后续迭代优先在 `config/knowhow/` 沉淀并持续校准：
- `interest_profile.md`（S/A/B/C 分级兴趣画像）
- `editorial_policy.md`（AI Daily News 精选标准与噪声一票否决清单）
- `x_curator_policy.md`（20–30 重点博主库 + 检索策略 + 互动标准）
- `eval_dataset.jsonl`（个人标注正负样本与入选/排除理由，驱动离线回归评测）
