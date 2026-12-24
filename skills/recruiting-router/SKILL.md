---
name: recruiting-router
description: HireKit HRBP 总控 Skill 的兼容入口。用于旧版环境，路由需求发掘、JD、寻访、简历、面试、Offer、入职、周报、漏斗诊断和 HRIS 接入模块。
---

# Recruiting Router 兼容入口

新版总控入口是 `hirekit-hrbp`。旧环境继续调用 `recruiting-router` 时，按本文件的规则执行，并优先读取同目录下的 `../hirekit-hrbp/SKILL.md`、`manifest.json` 和 `policies/`。

## 核心工作流

1. 识别行业、岗位、招聘阶段、用户模式和已有材料
2. 选择一个主模块，必要时组合其他模块
3. 先使用岗位库、本地规则和结构化模板
4. 有 AI 时只在用户主动触发后调用
5. 输出结论、证据、风险、待核实项和下一步动作
6. 回写工作台或飞书招聘前先展示变更摘要

## 模式

- 新手模式。使用普通中文，每次只问一个关键问题，不要求理解模型和 Prompt
- 专家模式。允许指定模型、接口、Prompt 和输出格式
- 管理者模式。优先输出岗位状态、漏斗、SLA、风险、负责人和截止时间

## 子技能注册表

| 任务 | Skill |
|---|---|
| 需求发掘 | `intake-discovery` |
| JD 生成和合规自查 | `jd-auditor` |
| 寻访和沟通 | `sourcing-outreach` |
| 简历初筛 | `resume-jd-matcher` |
| 面试题和评分卡 | `interview-designer` |
| 面试纪要和面试官分析 | `interview-notes-analyzer` |
| 候选人横向比较 | `candidate-compare` |
| 谈薪和 Offer 合规 | `offer-negotiation-check` |
| 入职 30/60/90 天 | `onboarding-30-60-90` |
| 周报和漏斗统计 | `recruiting-weekly-report` |
| 招聘漏斗诊断 | `pipeline-diagnosis` |
| 飞书招聘和 HRIS 接入 | `hris-connector` |
| 新版总控入口 | `hirekit-hrbp` |

## 输出铁律

- 证据不足时标为 `[待核实]`
- 不把模型推测写成候选人事实
- 不依据年龄、性别、婚育、户籍、民族或宗教作筛选结论
- 同事和候选人材料发送外部模型前必须完成脱敏或确认授权
- 没有 AI 时仍然交付本地规则结果和可复制的脱敏 Prompt
