# HRIS / ATS 系统适配接入指南（飞书招聘 · Moka · 北森 · BOSS直聘 · 猎聘 · 钉钉）

为了不破坏本工作台**零后端、零依赖、数据不出本机**的安全架构，我们提供 **三层渐进式接入方案**，覆盖从“完全不懂代码的 HR”到“企业级 OpenAPI 自动同步”的所有场景。

---

## 方案一：零代码智能 CSV 导入（推荐 · 30 秒上手）

适合 **飞书招聘、Moka、北森、BOSS直聘、猎聘、钉钉智能人事** 导出的候选人明细表：

1. 在原系统中导出候选人清单（`.csv` 格式）。
2. 打开本工作台「候选人跟进」→ 点击 **「批量导入 CSV」**。
3. 工作台会自动识别来源平台并完成 **字段映射 + 阶段归一化 + 按「姓名 + 岗位」去重合并**（保留原系统阶段名作为备注留痕）：

| 来源系统 | 自动识别表头关键词 | 阶段映射示例 |
|---|---|---|
| **飞书招聘 (Feishu Hire)** | `投递职位`、`招聘阶段`、`投递渠道` | `初筛/用人部门筛选` → `待筛选`；`Offer 沟通` → `Offer 已发`；`待入职` → `Offer 已签回` |
| **Moka / 北森** | `应聘职位`、`用人部门`、`简历来源` | `初试` → `待一面`；`复试` → `复试已排期`；`录用审批` → `录用审批中` |
| **BOSS直聘 / 猎聘** | `牛人姓名`、`沟通过`、`沟通职位` | `已联系/沟通中` → `邀约中`；`已约面` → `待一面`；`不合适` → `已淘汰` |

---

## 方案二：飞书 / 钉钉 / 企业微信群 Webhook 自动推周报

1. 在飞书群 / 钉钉群 / 企业微信群中添加一个 **自定义机器人**，复制其 `https://...` Webhook 地址。
2. 在工作台 **「周报与对账」→「📡 推送飞书/钉钉群」** 中粘贴地址，即可一键发送本周招聘周报。
3. 若浏览器直连被目标平台 CORS 策略拦截，弹窗内置 **「复制 curl 命令」**，或直接使用下方脚本发送。

---

## 方案三：飞书招聘 OpenAPI 自动拉取同步（`adapters/feishu-hire.mjs`）

适合需要定时从 **飞书招聘（Feishu Hire）** 拉取最新在招职位与投递记录，生成标准 `workbench-sync.json` 后在浏览器「📂 从本地文件载入并同步」打开（零 `npm install` 依赖，Node 18+ 直接运行）。

### 1. 飞书开放平台权限准备
在飞书开放平台创建企业自建应用，开通以下只读权限并发布版本：
- `hire:job:readonly`（获取职位列表）
- `hire:application:readonly`（获取投递与阶段进展）
- `hire:talent:readonly`（获取候选人基本信息）

### 2. 配置环境变量并运行同步

```bash
# PowerShell 示例（切勿把密钥写入代码或提交到 Git）
$env:FEISHU_APP_ID = "cli_xxxxxxxxxxxx"
$env:FEISHU_APP_SECRET = "xxxxxxxxxxxxxxxx"

# 拉取飞书招聘数据并生成标准同步文件
node adapters/feishu-hire.mjs --out feishu-workbench-sync.json
```

适配器会保留职位和投递的外部 ID、原始阶段、招聘类型、部门、城市、薪资带宽、负责人、面试官和简历链接等可用字段。若企业通过网关或测试代理访问飞书开放平台，可额外设置 `FEISHU_API_BASE`，例如 `https://your-gateway.example/open-apis`，默认仍使用 `https://open.feishu.cn/open-apis`。

生成 `feishu-workbench-sync.json` 后，打开工作台 **「资料与备份」→「📂 从本地文件载入并同步」** 选中该文件，即可把飞书招聘数据无缝载入工作台并建立双向本地落盘。

### 3. 定时推送周报到飞书群

```bash
$env:FEISHU_WEBHOOK_URL = "https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx"
node adapters/feishu-hire.mjs --push-webhook feishu-workbench-sync.json
```

---

## 开放中间格式规范（Open Recruiting Exchange Schema）

任意第三方 HRIS / 自研脚本只要输出如下结构的 JSON 文件，即可直接通过「📂 从本地文件载入并同步」接入本工作台：

```json
{
  "format": "ai-recruiting-workbench.demo.v1",
  "exportedAt": "2026-12-18T08:00:00.000Z",
  "state": {
    "version": 1,
    "activeIndustry": "tech-ai",
    "cleanSlate": true,
    "revision": "sync-20261218",
    "roles": [
      {
        "id": "role-1",
        "title": "后端开发工程师",
        "track": "社招",
        "scope": "部门需求",
        "status": "面试中",
        "asOf": "2026-12-18",
        "owner": "用人经理",
        "hc": 2,
        "sources": []
      }
    ],
    "cases": [
      {
        "id": "case-1",
        "name": "候选人甲",
        "track": "社招",
        "role": "后端开发工程师",
        "stage": "一面通过",
        "asOf": "2026-12-18",
        "due": "2026-12-20",
        "next": "安排业务复试",
        "notes": "同步自外部 HRIS",
        "sources": []
      }
    ],
    "actions": [],
    "checks": {},
    "history": []
  }
}
```
