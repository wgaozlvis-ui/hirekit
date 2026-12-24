---
name: hris-connector
description: 飞书招聘、Moka、北森、BOSS直聘、猎聘、钉钉智能人事等 HRIS/ATS 系统接入与数据同步专家。帮助 HR 与技术团队通过「智能 CSV 字段映射」「群机器人 Webhook 推送」或「OpenAPI 定时同步脚本（adapters/feishu-hire.mjs）」无缝对接本工作台。
---

# HRIS / ATS 系统适配接入（HRIS Connector）

在不破坏本工作台**零后端、数据不出本机**架构的前提下，打通飞书招聘（Feishu Hire）、Moka、北森、BOSS直聘、猎聘、钉钉智能人事等外部系统。

## 三层接入方案选型

| 方案 | 适用对象 | 核心步骤 |
|---|---|---|
| **方案 1 · 智能 CSV 导入** | 所有非技术 HR / HRBP | 从原系统导出 `.csv` → 在工作台「候选人跟进 → 批量导入 CSV」直接上传 → 自动识别平台并归一化阶段、按 `姓名+岗位` 去重 |
| **方案 2 · 群 Webhook 推送** | 需自动向团队群发周报 | 在飞书/钉钉/企业微信群建自定义机器人 → 在「周报与对账 → 📡 推送飞书/钉钉群」填入 Webhook 发送 |
| **方案 3 · OpenAPI 自动同步** | 有飞书开放平台权限或自动化定时任务 | 配置 `FEISHU_APP_ID` / `FEISHU_APP_SECRET` 运行 `node adapters/feishu-hire.mjs` → 生成 `feishu-workbench-sync.json` → 在工作台「从本地文件载入并同步」打开 |

## 工作流

当用户询问“怎么把飞书招聘 / Moka / 北森 / BOSS直聘 / 钉钉的数据同步进工作台”时：

1. **先确认用户技术条件**：问清对方是“只有导出表格权限的 HR”，还是“有飞书开放平台 AppID/Secret 的管理员/开发者”。
2. **输出对应接入指引**：
   - 若为非技术 HR：直接指导使用 CSV 导出，并给出目标系统与工作台 19 个标准阶段（`待筛选`、`邀约中`、`待一面`、`一面通过`、`复试已排期`、`Offer 已发`、`Offer 已签回`、`已入职`、`已淘汰` 等）的对应关系；
   - 若为飞书招聘管理员/开发者：提供 `adapters/feishu-hire.mjs` 的最小只读权限清单（`hire:job:readonly`、`hire:application:readonly`、`hire:talent:readonly`）和环境变量运行命令。
3. **提供自定义转换脚本（如对接 Moka/北森/自研系统）**：严格按照 `adapters/README.md` 中的 Open Recruiting Exchange Schema 输出 JSON，确保 `format` 为 `"ai-recruiting-workbench.demo.v1"` 且 `cleanSlate: true`。

## 安全与合规红线

- **严禁硬编码密钥**：`FEISHU_APP_ID`、`FEISHU_APP_SECRET`、`FEISHU_WEBHOOK_URL` 必须通过环境变量或浏览器本机存储读取，严禁写入代码或提交到任何 Git 仓库。
- **最小权限原则**：同步脚本只申请只读权限（`readonly`），不回写破坏原 HRIS 主系统审批流。
