# HireKit · 全流程多行业招聘工作台与 13 大 HR AI 技能套件

> **零后端、零依赖、单文件 HTML 本地优先 & 云同步招聘工作台** + **HireKit HRBP 总控 Skill 与 13 个端到端 HR / HRBP Agent Skills**
> 立足各行业真实招聘痛点，打通 **「需求发掘 → JD 生成与合规自查 → 渠道寻访与沟通急救 → 简历筛选评分 → 业务面试题 → 面试纪要分析 → 终面比选 → 谈薪与劳动法合规 → 30/60/90 天防流失 → 看板/CSV/周报对账」** 完整闭环。

[![Live Demo](https://img.shields.io/badge/Live%20Demo-在线体验-08685d.svg)](https://wgaozlvis-ui.github.io/hirekit/)
[![License: MIT](https://img.shields.io/badge/License-MIT-24634f.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Runtime%20Deps-0-173d41.svg)](#项目架构)
[![Local-First](https://img.shields.io/badge/Storage-Local--First-4f7a8b.svg)](#隐私与安全设计)

👉 **在线体验 Demo（内置 6 大真实行业全脱敏示例，可一键切换，支持免代码自定义公司与周期）**：https://wgaozlvis-ui.github.io/hirekit/

## 按岗位定制招聘流程

打开 [全流程招聘](https://wgaozlvis-ui.github.io/hirekit/#lifecycle)，先选行业、岗位和招聘类型，再点流程栏右上角的 **自定义流程**。同一岗位的校招、社招和校社招均可分别保存。

1. 选用快速补招、校招批次、HRBP 编制评审、产研技术面、制造与一线用工、电商与内容、医药与合规岗位、金融与企业销售或门店与连锁服务。也可复制已保存的其他流程，复制时不带入跟进记录。
2. 直接改名，拖动序号或用上下箭头排序。可以移除任意环节，至少保留一步。点 **添加环节** 可增加笔试、复试、背调授权或入职交接等任务，展开核对清单后每行填写一项。
3. 点 **保存流程** 后，步骤编号、页内标题、上一步和下一步自动更新。可加回移除的环节，也可恢复默认七步。原有工具改名后仍保留原功能。
4. 在新增环节选择岗位整体或某位候选人，填写负责人、日期及进展，勾选清单，再点 **创建跟进事项**。下次更新同一事项会保留变更历史。流程编辑和勾选清单均不会改变候选人看板阶段或面试结论。

流程配置随 JSON 备份、绑定文件和专属离线版迁移。新增环节尚未写入事项的个人草稿只在本机保存。旧备份没有流程设置时使用默认七步。顶部的传简历、候选人详情中的面试纪要与谈薪快捷入口可临时打开移除的工具。

![按岗位调整校招批次和核对清单](docs/assets/preview-workflow.png)

---

## 界面预览

### 1. 工作总览 · 周期目标分格 + SLA 红灯预警 + 漏斗瓶颈自动诊断
![工作总览](docs/assets/preview-home.png)

### 2. 全流程招聘引擎 · 6 大行业痛点提示 + JD 生成与实时合规体检
![全流程招聘引擎与JD自查](docs/assets/preview-lifecycle-jd.png)

### 3. 简历结构化初筛 · 本地 JD 关键词覆盖分析 + 四维循证评分卡
![简历结构化初筛](docs/assets/preview-lifecycle-screen.png)

### 4. 候选人看板（Kanban）· 一键推进阶段 + SLA 预警 + CSV 批量导入导出
![候选人看板](docs/assets/preview-kanban.png)

### 5. 周报与对账 · 周期累计核对快照 + 一键导出 TXT / Markdown 周报
![周报与对账](docs/assets/preview-report.png)

---

## 适配 6 大主流行业的真实招聘现状

不同于脱离业务的泛化模板，本工作台从各行业 HR / HRBP 一线真实卡点出发，内置 **6 大行业全流程模板与完整可切换行业示例库**：

| 行业模板 | 典型岗位 | 真实一线痛点与必查锚点 |
|---|---|---|
| **互联网 / AI 产研** | 后端 / AI 全栈、B 端 SaaS / AI 产品、测开 QA | 简历包装与 AI 代写泛滥、多 Offer 截胡 → 剥离“我们团队”水分、24h 反馈 SLA、并发/评测场景追问 |
| **智能制造 / 电子硬件** | PIE 制程工艺、嵌入式（MCU/Linux）、品质 QE、硬件研发 | 产线驻厂/倒班劝退、竞业严格、工科地域集中 → 前置食宿班车卖点、4M1E/8D 与仪器实操、竞业排查 |
| **电商 / 内容消费与运营** | 千川信息流投手、货架电商运营、短视频编导 / AI 内容 | 历史 ROI/GMV 注水、流动率高、提成复杂 → 脱敏后台复盘与掉量归因、试稿/试镜、书面明晰提成口径 |
| **生物医药 / 医疗大健康** | 临床监查员（CRA/SCRA）、医疗器械注册 / 体系（RA/QA） | 执业资格/GCP 硬门槛高、高频出差、学术合规极严 → 前置查验 GCP 与中心经历、确认出差补贴与合规底线 |
| **金融 / 企服 B2B 销售** | B2B 大客户销售（KA）、售前解决方案架构师 | 业绩注水、底薪提成博弈、客户资源合规 → 10 分钟客户异议 Role-play 演练、独立新签核验、信用背调 |
| **企业职能 / 综合管理** | 招聘 BP / 综合 HR、财务 BP / 经营分析 | 易招到不懂业务的纯事务后台 → 增加 30 分钟实操案例/Excel 建模、考察跨部门推动阻力与结果 |

---

## 核心功能一览

### 1. HireKit 零依赖招聘工作台（网页 / 桌面端 App）
- **SLA 风险红灯预警条**：首页与候选人列表自动标出 `反馈超48h`、`高危防鸽（终面/审批/待签 Offer）` 与 `跟进逾期`。
- **候选人表格 + 看板（Kanban）双视图**：5 阶段漏斗泳道一目了然，支持一键推进阶段并自动写入变更审计历史。
- **CSV 批量导入去重 & Excel 一键导出**：无缝承接 BOSS直聘 / 猎聘 / 飞书导出的候选人表，按「姓名 + 岗位 + 招聘类型」合并，重复导入相同记录不追加备注或变更历史；导出自带 UTF-8 BOM，Windows Excel 打开零乱码。
- **直接上传简历即初筛（`.pdf` / `.docx` / `.txt` / `.md`）**：工作台使用内置的 PDF.js 5.6.205 在浏览器本地提取文字层，支持中文字体映射、查看关键词原句、区分仅了解的技能。扫描件和缺少可读文字的页面需核对原件并补充正文。关键词覆盖率仅用于定位证据，不能代替面试判断。PDF.js 采用 [Apache-2.0 许可](src/pdfjs/LICENSE)，构建时内嵌官方 pdfjs-dist 包 build 目录的两个 gzip 压缩模块，无需外部 CDN。
- **HRIS / 招聘平台无缝接入（[`adapters/`](adapters/README.md)）**：支持**飞书招聘、Moka、北森、BOSS直聘、猎聘、钉钉**导出 CSV 自动识别字段并归一化阶段；支持「周报与对账」一键 **Webhook 推送飞书/钉钉/企业微信群**；同时提供零依赖 [`adapters/feishu-hire.mjs`](adapters/feishu-hire.mjs) 脚本通过飞书 OpenAPI 拉取职位与投递数据。
- **零代码自定义工作台设置**：非技术 HR 无需装 Node 或改代码，点击左下角设置公司、负责人、招聘周期、业务核对日和分岗入职目标。未填写的实绩显示为待核。
- **独立面试分析板块**：分别记录「我的面试复盘」「面试官分析」和「同事历史案例」。同事案例的简历正文改为直接上传 `.pdf`，浏览器本地提取文字层并保留文件名与解析提示；本地规则可识别 STAR、量化证据、岗位关键词、开放式问题、连续追问与面试风险。配置 AI 后可在分析弹窗直接运行深度分析，未配置时仍可复制脱敏 Prompt，简历和逐字稿默认只保存在本机。
- **飞书招聘接入中心**：在「资料与备份」集中使用飞书招聘 CSV 导入、OpenAPI 只读同步说明、同步命令复制、飞书群周报入口和当前同步状态。OpenAPI 适配器会保留职位/投递外部 ID、原始阶段、招聘类型、部门、城市、薪资带宽、负责人、面试官、简历链接等字段，密钥只通过本机环境变量传入。
- **工程级本地可靠性**：`navigator.locks` + `revision` 乐观并发锁、字段级变更日志、恢复/重置前自动 JSON 快照备份、移动端完整响应式。

### 2. HireKit HRBP 总控 Skill 与 13 个专业模块（`skills/`）

标准 `SKILL.md` 规范，直接兼容 **Claude Code、Codex、Cursor、Antigravity**。同事只需要使用 `hirekit-hrbp` 总入口，系统会按招聘目标按需读取专业模块。

| # | Skill | 适用阶段与核心能力 |
|---|---|---|
| 0 | [`hirekit-hrbp`](skills/hirekit-hrbp/SKILL.md) | **总控入口**：支持新手、专家、管理者三种模式，自动调度专业模块 |
| 兼容 | [`recruiting-router`](skills/recruiting-router/SKILL.md) | 旧版总控入口，自动指向 `hirekit-hrbp` |
| 1 | [`intake-discovery`](skills/intake-discovery/SKILL.md) | **需求发掘**：用人经理访谈提纲、90 天交付与硬门槛分层对齐 |
| 2 | [`jd-auditor`](skills/jd-auditor/SKILL.md) | **JD 生成与自查**：排查就业歧视/限流词、空泛套话，输出官网版 + BOSS 高转化版 |
| 3 | [`sourcing-outreach`](skills/sourcing-outreach/SKILL.md) | **寻访与沟通急救**：三层布尔搜索串、对标企业地图 + 6 大高频尴尬场景话术 |
| 4 | [`resume-jd-matcher`](skills/resume-jd-matcher/SKILL.md) | **简历结构化初筛**：四维循证评分（拒绝脑补）+ 面试深挖题 + 个性化邀约 |
| 5 | [`interview-designer`](skills/interview-designer/SKILL.md) | **面试题与评分卡**：分行业高区分度业务场景题、STAR 追问与红绿评分锚点 |
| 6 | [`interview-notes-analyzer`](skills/interview-notes-analyzer/SKILL.md) | **面试纪要分析**：飞书妙记/逐字稿 STAR 循证拆解、剥离“团队光环”与风险提取 |
| 7 | [`candidate-compare`](skills/candidate-compare/SKILL.md) | **终面横向比选**：多人终面 6 维对比矩阵、薪资 ROI 与备选保活策略 |
| 8 | [`offer-negotiation-check`](skills/offer-negotiation-check/SKILL.md) | **谈薪与劳动法核查**：总包拆解、异议脚本 + 中国《劳动合同法》Offer 条款红线体检 |
| 9 | [`onboarding-30-60-90`](skills/onboarding-30-60-90/SKILL.md) | **入职融入防流失**：T+1/T-7/T-1 保温日历、30/60/90 天里程碑与试用期回访提纲 |
| 10 | [`recruiting-weekly-report`](skills/recruiting-weekly-report/SKILL.md) | **去重统计与周报**：多渠道候选人清洗去重、漏斗周报与工作台增量 JSON 生成 |
| 11 | [`pipeline-diagnosis`](skills/pipeline-diagnosis/SKILL.md) | **漏斗瓶颈诊断**：0–100 招聘就绪度评分（Hiring Readiness Score）与 7 天破局动作 |
| 12 | [`hris-connector`](skills/hris-connector/SKILL.md) | **HRIS 系统接入**：飞书招聘、Moka、北森、BOSS直聘、钉钉 CSV 映射、Webhook 与 OpenAPI 同步 |

---

## 快速开始

### 方式一：零门槛直接使用（推荐给所有非技术 HR）

1. 打开在线 Demo：https://wgaozlvis-ui.github.io/hirekit/ （或下载仓库后直接双击 [`docs/index.html`](docs/index.html) 离线运行）。
2. 点击首页 **「✨ 清空示例，开启我的工作台」**，填入你的公司名和姓名，即可开启个人台账。只移除未改动的示例，保留自己新增、导入或编辑过的记录。旧版已设置公司名称的工作台会自动采用这一规则。请复核曾修改过的样例。
   - 工作台左下角可设置周期目标，核对日留空时跟随上海日期。周报按进展日期归集，CSV 请填写招聘类型和进展日期。
   - 在「全流程招聘」中按岗位保存需求草稿。初筛分数仅供复核，建档后阶段为待筛选。谈薪默认值为模拟数据。切换候选人前可点「清除候选人草稿」。
   - 发布开源版本时，仅提交通用源码和脱敏示例。个人 JSON 备份、CSV 和专属离线 HTML 均可能含有敏感数据，请单独妥善保管。
3. **四种持久记忆 & 跨设备同步方式任选**（数据完全归你所有）：
   - **GitHub Gist 个人同步（可选）**会传输台账和已有内置工具的草稿。Secret Gist 支持持有链接的人访问，使用前请核实组织授权与数据处理规则。
   - **浏览器自动记忆**：所有新增/编辑/全流程草稿自动实时存入 `localStorage`，刷新不丢失；
   - **💾 绑定本地同步文件（Chrome/Edge）**：选定桌面或网盘（OneDrive/坚果云等）里的 `.json` 文件，每次修改自动落盘，轻松跨电脑同步；
   - **⬇ 打包下载专属离线版（`.html`）**：一键把你当前的公司设置、自定义岗位与候选人台账打包进一个独立 `.html` 文件，拷到任何电脑双击即可打开继续工作。
4. **💻 一键变成电脑桌面端 App**（详见 [`desktop/README.md`](desktop/README.md)）：
   - **在线安装为桌面 App（PWA）**：用 Edge / Chrome 打开在线页后点击顶部「💻 桌面端」（或地址栏安装图标），即可安装到 Windows/macOS 桌面与开始菜单，独立窗口、无地址栏、断网可用；
   - **Windows 独立应用窗口**：克隆仓库后运行 `npm run desktop`，或运行 `desktop/install-shortcut.ps1` 直接在桌面生成应用快捷方式。

### 方式二：二次开发与本地构建（Node.js 18+，零 `npm install` 依赖）

```bash
git clone https://github.com/wgaozlvis-ui/hirekit.git
cd hirekit

npm run build          # 编译生成单文件 docs/index.html
npm run verify         # 运行全链路无头浏览器 E2E 与移动端响应式校验
npm run screenshots    # 生成 6 张界面预览图和应用图标
npm run audit:skills   # 校验总控 Skill、13 个专业模块、路由注册与防幻觉红线
npm run package:skill  # 生成可直接分享给同事的 HireKit HRBP Skill 文件夹
npm run audit:privacy  # 推送前扫描手机号、私人邮箱、内网域名与本地路径
```

### 方式三：安装 HireKit HRBP 总控 Skill

运行 `npm run package:skill` 生成 `dist/hirekit-hrbp/`，把整个文件夹复制到同事的 Agent（Claude Code / Codex / Cursor / Antigravity）的 `skills/` 目录即可。根目录的 `SKILL.md` 是唯一入口，`modules/` 保存 12 个专业模块，`policies/` 保存证据、隐私和使用模式规则。

同事可以直接说“我要招一个 Java 后端工程师，帮我从需求开始做”，无需学习 Skill 名称、Prompt 或模型参数。懂 AI 的 HR 可以进入专家模式指定模型和 Prompt。

---

## 项目架构

```text
hirekit/
├── data/                        # 可配置数据层与 6 大行业全流程模板
│   ├── workspace.json           # 默认空间元信息、周期配置、首页动态
│   ├── roles.json               # 周期目标与部门岗位需求
│   ├── business.json            # 业务场景、澄清要点与面试题
│   ├── pipeline.json            # 候选人、跟进事项、复盘统计、初始对账
│   └── presets.json             # 6 大行业全流程模板、行业示例包与 6 场景沟通急救包
├── src/                         # 零依赖前端源码
│   ├── index.template.html      # 单文件 HTML 骨架
│   ├── workbench.css            # 桌面端 + 移动端响应式样式（含看板/SLA/全流程）
│   ├── base.js                  # 状态管理、并发锁、CSV 读写、SLA 预警、自定义设置
│   ├── edit.js                  # 表单校验、查重、字段级变更审计历史
│   ├── report.js                # 周期对账、自然周切片、TXT/Markdown 导出
│   ├── workflow.js              # 岗位流程、场景模板、排序、核对清单与跟进事项
│   ├── lifecycle.js             # 7 个内置工具及可配置的环节导航
│   ├── interview.js             # PDF 简历上传、面试分析与 AI 深度复盘
│   ├── integrations.js          # 飞书招聘接入中心与 AI 状态面板
│   └── views.js                 # 9 大视图（含 Kanban 看板）渲染与事件路由
├── scripts/
│   ├── build.cjs                # 单文件编译器 + Schema/语法校验
│   ├── verify.cjs               # 全链路无头浏览器 E2E + 移动端溢出校验
│   ├── capture-screenshots.cjs  # Retina 高清界面截图生成脚本
│   └── audit-privacy.cjs        # 推送前隐私与敏感信息扫描脚本
├── skills/                      # HireKit HRBP 总控 Skill + 13 个专业模块
└── docs/
    ├── index.html               # 编译产出的单文件工作台（GitHub Pages 入口）
    └── assets/                  # README 高清界面预览图
```

---

## 隐私与开源致谢

- **本地优先**。默认将数据存储在当前浏览器。启用外部 AI 或 Gist 时，对应内容会发送到所选服务。请遵守所在组织的数据处理要求，避免分享真实简历、面试记录、同步文件或访问凭据。公开仓库只使用模拟数据，提交前运行 `npm run audit:privacy`。
- **开源灵感致谢**：部分 Skill 架构与招聘就绪度评估思路参考了 GitHub 开源社区 MIT 协议项目 [`ai-recruiter-claude`](https://github.com/zubair-trabzada/ai-recruiter-claude) 与 [`hr-recruiting-skills`](https://github.com/saizul/hr-recruiting-skills)，并结合国内多行业 HR / HRBP 一线实务与中国《劳动合同法》进行了全面重构与本土化扩展。

## License

[MIT](LICENSE)
