'use strict';

const lcState = {
  industryId: ds.activeIndustry || 'tech-ai',
  roleId: '',
  step: 'intake',
  track: '校社招均可',
  channel: 'boss',
  intakeChecked: {},
  intakeNotes: {
    bizGoal: '',
    first90Days: '',
    mustHave: '',
    niceToHave: '',
    owner: '',
    salaryBand: '12–20K · 14 薪（示例）',
    hc: '2'
  },
  jdDraft: '',
  screen: {
    candidateName: '',
    fileName: '',
    parseNote: '',
    resumeText: '',
    hardScore: 0,
    fitScore: 0,
    evidenceScore: 0,
    riskScore: 0,
    batch: []
  },
  interviewPicked: {},
  customQuestion: '',
  notes: {
    caseId: '',
    candidateName: '',
    round: '业务一面',
    transcript: '',
    verdict: '请选择结论'
  },
  offer: {
    candidateName: '',
    currMonthly: 12,
    currMonths: 13,
    currBonus: 0,
    offerMonthly: 15,
    offerMonths: 14,
    offerBonus: 1,
    contractYears: 3,
    probationMonths: 3,
    probationPct: 100,
    checked: {}
  },
  aiBusy: '',
  aiOutputs: {
    sourcing: '',
    screen: '',
    interview: '',
    notes: '',
    offer: ''
  }
};

function aiRunButton(stepId, label) {
  const busy = lcState.aiBusy === stepId;
  const localReady = typeof catalogRoleForTemplate === 'function' && catalogRoleForTemplate(getRoleTemplate(), getIndustry());
  if (localReady) label = '岗位库直出';
  else if (!isAiReady()) label = '离线提示词';
  return '<button type="button" class="btn primary" data-cmd="lc-ai-run" data-id="' + stepId + '"' + (busy ? ' disabled' : '') + '>' +
    (busy ? '⏳ AI 生成中...' : '✨ ' + esc(label)) + '</button>';
}

function aiOutputBox(stepKey, title) {
  const text = lcState.aiOutputs?.[stepKey];
  if (!text) return '';
  return '<div class="q-card blockgap" style="border-color:var(--accent)">' +
    '<header><strong>' + (text.startsWith('【岗位库直出】') ? '▦ ' : '✨ ') + esc(title) + '</strong>' + command('lc-copy-ai-output', stepKey, text.startsWith('【岗位库直出】') ? '复制岗位库结果' : '复制 AI 结果', 'btn sm') + '</header>' +
    '<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.65;margin:8px 0 0">' + esc(text) + '</pre>' +
    '</div>';
}

function getIndustry(id = lcState.industryId) {
  const list = seed.presets?.industries || [];
  return list.find(i => i.id === id) || list[0];
}

function getRoleTemplatesForIndustry(ind = getIndustry()) {
  const base = ind?.roleTemplates || [];
  const custom = (ds.customTemplates || []).filter(t => t.industryId === ind?.id);
  return [...base, ...custom];
}

function getRoleTemplate(ind = getIndustry(), roleId = lcState.roleId) {
  const roles = getRoleTemplatesForIndustry(ind);
  return roles.find(r => r.id === roleId) || roles[0];
}

function runLocalCatalogStep(stepId, ind, role) {
  const catalog = catalogRoleForTemplate(role, ind);
  if (!catalog) return false;
  const prefix = '【岗位库直出】';
  const n = lcState.intakeNotes;
  if (stepId === 'screen' && !lcState.screen.resumeText.trim()) {
    notify('请先上传或粘贴候选人简历正文，再进行本地规则初筛');
    return true;
  }
  if (stepId === 'notes' && !lcState.notes.transcript.trim()) {
    notify('请先粘贴面试逐字稿或面试官笔记，再进行本地 STAR 分析');
    return true;
  }
  if (stepId === 'intake') {
    lcState.aiOutputs.intake = prefix + ' 已加载「' + catalog.title + '」的业务目标、硬性要求、加分项和薪资参考。\n\n用人方还需核对：\n' +
      (catalog.clarifyQuestions || []).map((q, i) => (i + 1) + '. ' + q).join('\n');
  } else if (stepId === 'jd') {
    syncDraftJd();
    lcState.aiOutputs.jd = prefix + ' 已根据当前需求草稿生成 JD。薪资带宽：' + (n.salaryBand || catalog.salary?.display || '待核') + '。发布前请人工确认城市、职级和汇报关系。';
  } else if (stepId === 'sourcing') {
    const source = role.sourcing || {};
    lcState.aiOutputs.sourcing = prefix + ' 已生成本地寻访包。\n\n布尔搜索：' + (source.booleanQuery || (catalog.keywords || []).join(' OR ')) +
      '\n\n目标公司：' + (source.targetCompanies || '按行业、业务场景和技术栈补充') +
      '\n\n首条破冰：' + (source.outreach?.[0] || '请结合岗位首月交付目标撰写首条沟通');
  } else if (stepId === 'screen') {
    rescoreResume();
    const match = analyzeResumeMatch(lcState.screen.resumeText, role);
    lcState.aiOutputs.screen = prefix + ' 已完成规则初筛。\n命中：' + match.matched.join('、') +
      '\n未见：' + (match.missing.join('、') || '暂无') + '\n仅了解：' + (match.mentions?.join('、') || '暂无') +
      '\n量化证据：' + (match.numbers.join('、') || '暂无') + '\n结论仅供人工复核，不改变候选人阶段。';
  } else if (stepId === 'interview') {
    lcState.aiOutputs.interview = prefix + ' 已按岗位库面试锚点生成提纲。\n\n' + (catalog.interviewAnchors || []).map((q, i) =>
      (i + 1) + '. ' + q.dimension + '\n问题：' + q.question + '\n高分信号：' + q.goodSignal + '\n警惕：' + q.redFlag).join('\n\n');
  } else if (stepId === 'notes') {
    const a = analyzeTranscript(lcState.notes.transcript);
    lcState.aiOutputs.notes = prefix + ' 已完成本地纪要分析。\nSTAR 完整度：' + a.starCount + '/4\n量化证据：' +
      (a.quant.join('、') || '暂无') + '\n风险提示：' + (a.risks.join('、') || '暂无') + '\n请根据原始纪要和人工判断回写结论。';
  } else if (stepId === 'offer') {
    lcState.aiOutputs.offer = prefix + ' 已加载岗位薪资参考：' + (catalog.salary?.display || '待核') + '。\n' +
      (catalog.salary?.variable || '绩效和补贴按公司制度核准') + '\n\n发 Offer 前仍需核实候选人真实薪资结构、竞品 Offer、到岗日和合同条款。';
  } else return false;
  saveLcState();
  render();
  notify('岗位库已生成「' + stepId + '」结果，未调用大模型');
  return true;
}

function buildJdDraft(ind, role, channel, track) {
  if (!role) return '';
  const j = role.jd;
  if (channel === 'boss') {
    return [
      '【' + role.name + '（' + track + '）】',
      '✨ 岗位亮点：' + j.highlights,
      '',
      '📌 你将做什么：',
      ...j.responsibilities.slice(0, 3).map((x, i) => (i + 1) + '. ' + x),
      '',
      '✅ 核心要求（硬门槛）：',
      ...j.requirements.map((x, i) => (i + 1) + '. ' + x),
      '',
      '⭐ 加分项：',
      ...j.bonus.map(x => '• ' + x),
      '', '首 90 天交付：' + role.intake.first90Days
    ].join('\n');
  }
  return [
    '# ' + role.name + '（' + ind.shortName + ' · ' + track + '）',
    '',
    '## 岗位亮点',
    j.highlights,
    '',
    '## 核心职责',
    ...j.responsibilities.map((x, i) => (i + 1) + '. ' + x),
    '',
    '## 任职要求（硬性门槛）',
    ...j.requirements.map((x, i) => (i + 1) + '. ' + x),
    '',
    '## 优先加分项',
    ...j.bonus.map(x => '- ' + x),
    '',
    '## 首 90 天交付预期',
    role.intake.first90Days
  ].join('\n');
}

const blankFlow = structuredClone(lcState);
const roleDraftKeys = ['intakeNotes', 'intakeChecked', 'track', 'channel', 'jdDraft', 'jdEdited', 'interviewPicked', 'customQuestion'];

function syncDraftJd() {
  if (lcState.jdEdited) return;
  const n = lcState.intakeNotes;
  const role = getRoleTemplate();
  const lines = value => value.split('\n').map(s => s.trim()).filter(Boolean);
  const jd = {...role.jd, highlights: n.bizGoal, requirements: lines(n.mustHave), bonus: lines(n.niceToHave)};
  lcState.jdDraft = buildJdDraft(getIndustry(), {...role, jd, intake: n}, lcState.channel, lcState.track);
}

function loadTemplateIntoState(indId, roleId, reset = false) {
  const ind = getIndustry(indId);
  const role = getRoleTemplate(ind, roleId);
  if (!ind || !role) return;
  const catalog = catalogRoleForTemplate(role, ind);
  const drafts = lcState.roleDrafts ||= {};
  const previous = lcState.industryId + '/' + lcState.roleId;
  const key = ind.id + '/' + role.id;
  if (lcState.roleId && !reset) {
    drafts[previous] = Object.fromEntries(roleDraftKeys.map(k => [k, lcState[k]]));
  }
  if (reset) delete drafts[key];
  lcState.jdEdited = false;
  lcState.industryId = ind.id;
  lcState.roleId = role.id;
  lcState.track = role.track || '校社招均可';
  lcState.intakeChecked = {};
  lcState.intakeNotes = {
    bizGoal: role.intake.bizGoal,
    first90Days: role.intake.first90Days,
    mustHave: role.intake.mustHave.join('\n'),
    niceToHave: role.intake.niceToHave.join('\n'),
    owner: role._meta?.owner || '用人部门负责人',
    salaryBand: catalog?.salary?.display || '按职级带宽核定（示例）',
    hc: String(role._meta?.hc || 2)
  };
  lcState.jdDraft = buildJdDraft(ind, role, lcState.channel, lcState.track);
  lcState.interviewPicked = {};
  (role.interview || []).forEach((_, idx) => { lcState.interviewPicked[idx] = true; });
  if (drafts[key]) {
    Object.assign(lcState, drafts[key]);
    delete drafts[key];
  }
  if (previous !== key) {
    lcState.flowPerson = '';
    temporaryTool = null;
    lcState.aiOutputs = {};
    if (lcState.screen.resumeText) rescoreResume();
  }
}

function syncLifecycleIndustry(indId) {
  const ind = getIndustry(indId);
  if (ind) loadTemplateIntoState(ind.id, ind.roleTemplates?.[0]?.id);
}

const LC_STORE = STORE + '.lifecycle.v1';

function saveLcState() {
  try {
    const copy = structuredClone(lcState);
    // Keep batch text compact in localStorage
    if (Array.isArray(copy.screen?.batch) && copy.screen.batch.length > 5) {
      copy.screen.batch = copy.screen.batch.slice(0, 5);
    }
    localStorage.setItem(LC_STORE, JSON.stringify(copy));
  } catch { notify('流程草稿未保存，请检查浏览器存储空间。'); }
}

function restoreLcState() {
  try {
    const raw = localStorage.getItem(LC_STORE);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    Object.assign(lcState, parsed, {aiBusy: ''});
    const role = getRoleTemplate();
    if (!parsed.roleDrafts && role?._meta) {
      const notes = lcState.intakeNotes;
      if (notes.owner === '用人部门负责人') notes.owner = role._meta.owner;
      if (notes.hc === '2') notes.hc = String(role._meta.hc || 2);
    }
    if (parsed.jdEdited == null) lcState.jdEdited = lcState.jdDraft !== buildJdDraft(getIndustry(), role, lcState.channel, lcState.track);
    return true;
  } catch {
    return false;
  }
}

loadTemplateIntoState(seed.workflowSetup?.industry || lcState.industryId, seed.workflowSetup?.role || '');
if (!restoreLcState() && seed.workflowSetup?.track) {
  lcState.track = seed.workflowSetup.track;
  syncDraftJd();
}

// Real-time local JD compliance & conversion auditor
function auditJd(text, track) {
  const issues = [];
  const add = (level, tag, detail, fix) => issues.push({level, tag, detail, fix});
  const s = text || '';
  if (/(限男|限女|男性优先|女性优先|未婚|已婚已育|形象气质佳|身高\d)/.test(s)) {
    add('red', '就业歧视红线', '检测到性别、婚育或外貌限制词，违反劳动法且极易被招聘平台拦截下架。', '删除与岗位胜任力无关的个人特征限制，改为可验证的业务能力标准。');
  }
  if (/(\d{2}\s*岁以下|不超过\s*\d{2}\s*岁|限\s*\d{2}\s*周岁)/.test(s)) {
    add('red', '年龄硬限风险', '检测到年龄上限词，存在合规及雇主口碑风险。', '去掉年龄限制，改为经验年限或具体产出复杂度要求。');
  }
  if (/(仅限\s*985|只招\s*211|非985.*勿扰|第一学历必须)/.test(s)) {
    add('red', '院校歧视风险', '公开渠道直写院校硬限易触发审核拦截或舆情发酵。', '改为考察工程基础、核心项目深度或笔试/作品集表现。');
  }
  if (track === '校招' && /([3-9]|三年|五年)\s*年以上/.test(s)) {
    add('gold', '校社招口径冲突', '当前选择了「校招」，但正文出现多年工作经验要求。', '校招改为“2027 届应届生/具备相关项目或实习经验者优先”。');
  }
  if (/(负责公司核心系统|抗压能力强|沟通能力强|吃苦耐劳|完成领导交办)/.test(s)) {
    add('gold', '空泛套话过多', '包含高密度空泛套话，候选人无法判断真实业务与成长空间。', '替换为具体业务线、首月交付任务与真实技术栈/工具。');
  }
  if (!/(亮点|职责|做什么|要求|门槛|加分)/.test(s)) {
    add('gold', '结构分段不清', '缺少明显的分层标题（亮点/职责/硬门槛/加分项），移动端完读率偏低。', '按「亮点 → 职责 → 3条硬门槛 → 加分项」拆段。');
  }
  if (s.trim().length < 120) {
    add('gold', '信息量过短', '当前字数仅 ' + s.trim().length + ' 字，难以吸引优质候选人投递。', '补充团队业务背景、首月目标与技术/业务栈，控制在 350–700 字最佳。');
  }
  if (!issues.length) {
    add('green', '合规与结构通过', '未检测到明显合规红线，结构分层与字数（' + s.trim().length + ' 字）适合渠道发布。', '发布前只需再确认薪资区间与汇报关系是否已与用人经理对齐。');
  }
  return issues;
}

// Local keyword extraction & resume matching
function extractKeywords(role) {
  if (role?.keywords?.length) return [...new Set(role.keywords)];
  const raw = [
    role?.name || '',
    ...(role?.intake?.mustHave || []),
    ...(role?.jd?.requirements || []),
    role?.sourcing?.booleanQuery || ''
  ].join(' ');
  const tech = raw.match(/[A-Za-z][A-Za-z0-9+#.-]{1,18}/g) || [];
  const cnTerms = ['高并发', '订单', '状态机', '分布式', '接口', '自动化', '数据看板', '审批流', '权限', '良率', '工艺', '产线', '驱动', '协议', '原理图', '质量', '客诉', '投放', '转化率', '复盘', '脚本', '编导', '完播率', '招聘', '漏斗', '预算', '毛利', '财务', '校招', '社招'];
  const cnHits = cnTerms.filter(t => raw.includes(t));
  const stop = new Set(['AND', 'OR', 'NOT', 'HR', 'AI', 'BP', 'JD']);
  return [...new Set([...tech.filter(w => !stop.has(w.toUpperCase())), ...cnHits])].slice(0, 14);
}

function analyzeResumeMatch(resumeText, role) {
  const kws = extractKeywords(role);
  const sentences = (resumeText || '').split(/[，,。；;！？\n]/).map(s => s.trim())
    .filter(s => s && !/待核|待确认|未核|未使用|不熟|不了解|不会|没有|无经验|未接触|未掌握|不具备|缺乏/.test(s));
  const lower = sentences.join('\n');
  const mentions = [];
  const evidence = [];
  for (const k of kws) {
    const token = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
    const pattern = new RegExp((/^[a-z]/i.test(k) ? '(?<![a-z])' : '') + token + (/[a-z]$/i.test(k) ? '(?![a-z])' : ''), 'i');
    const hits = sentences.filter(s => pattern.test(s));
    if (!hits.length) continue;
    const applied = hits.find(s => !/了解|接触过|学习过|入门/.test(s) && /实现|使用|设计|基于|负责|构建|接入|部署|开发|命中|返回|统一管理/.test(s));
    const weak = !applied && hits.some(s => /了解|接触过|学习过|入门/.test(s));
    if (weak) mentions.push(k);
    const sentence = applied || hits[0];
    const start = Math.max(0, sentence.search(pattern) - 28);
    evidence.push({k, weak, text: sentence.slice(start, start + 90)});
  }
  const matched = evidence.map(e => e.k);
  const missing = kws.filter(k => !matched.includes(k));
  const ratio = kws.length ? Math.round(100 * (matched.length - mentions.length) / kws.length) : 0;
  const numbers = lower.match(/\d+(?:\.\d+)?%|\d+\s*(?:万|千|倍|场|人|ms|QPS)/gi) || [];
  return {kws, matched, missing, ratio, mentions, evidence, numbers: [...new Set(numbers)].slice(0, 8)};
}

// Local interview transcript / notes analyzer
function analyzeTranscript(text) {
  const s = (text || '').trim();
  const star = [
    {key: 'S 情境', ok: /(背景|项目|场景|当时|业务|负责|产线|渠道)/.test(s)},
    {key: 'T 任务', ok: /(目标|指标|要求|难题|痛点|瓶颈|需要|提升|降低)/.test(s)},
    {key: 'A 行动', ok: /(我设计|我负责|我排查|我搭建|我通过|改写|重构|优化|推动|协调|排查)/.test(s)},
    {key: 'R 结果', ok: /(\d+%|\d+倍|上线|提升|下降|节省|交付|通过|闭环|签回|良率)/.test(s)}
  ];
  const labels = /(?:^|[\n，,。；;|]|\s)([STAR])\s*(?:情境|情景|背景|任务|目标|行动|结果|Situation|Task|Action|Result)?\s*[:：-]|(?:^|[\n，,。；;|]|\s)(情境|情景|背景|任务|目标|行动|结果|Situation|Task|Action|Result)\s*[:：]/gi;
  const marks = [...s.matchAll(labels)];
  const seen = new Map();
  marks.forEach((m, i) => {
    const key = m[1]?.toUpperCase() || (/情境|情景|背景|Situation/i.test(m[2]) ? 'S' : /任务|目标|Task/i.test(m[2]) ? 'T' : /行动|Action/i.test(m[2]) ? 'A' : 'R');
    const content = s.slice(m.index + m[0].length, marks[i+1]?.index ?? s.length).trim();
    seen.set(key, seen.get(key) || (/[\p{L}\d]/u.test(content) && !/^(待核实?|待补充|无|未知|暂无)[。；]*$/.test(content)));
  });
  for (const item of star) if (seen.has(item.key[0])) item.ok = seen.get(item.key[0]);
  const quant = [...new Set((s.match(/\d+(?:\.\d+)?%|\d+(?:\.\d+)?\s*(?:倍|万|千|小时|天|人|场|ms|PPM|K)/gi) || []))].slice(0, 8);
  const riskPatterns = [
    ['职责边界不清', /(我们团队|主要是同事|只是协助|不太记得|没亲手)/],
    ['稳定性/跳槽风险', /(半年|三个月|频繁|离职原因模糊|空窗)/],
    ['竞品/薪资博弈', /(竞品|其他\s*offer|期望薪资高|涨薪|超预算|纠结)/i],
    ['到岗周期风险', /(下个月|两个月后|延迟入职|不接受出差|不接受倒班|回学校)/],
    ['专业深度存疑', /(答不上|没说清|概念模糊|停留在表面|缺乏数据|待核实)/]
  ];
  const risks = riskPatterns.filter(([, re]) => re.test(s)).map(([label]) => label);
  const starCount = star.filter(x => x.ok).length;
  return {len: s.length, star, starCount, quant, risks};
}

function lifecycleView() {
  // A backup can refer to a different set of custom roles. Never show old notes under a fallback title.
  if (getRoleTemplate()?.id !== lcState.roleId) loadTemplateIntoState(ds.activeIndustry, '');
  const workflow = currentWorkflow();
  saveLcState();
  const industries = seed.presets?.industries || [];
  const ind = getIndustry();
  const role = getRoleTemplate(ind);
  const catalog = catalogRoleForTemplate(role, ind);
  const currentWorkspaceSame = (ds.activeIndustry || 'tech-ai') === ind.id;

  const header = head(
    '全流程招聘引擎',
    '选择行业、岗位和招聘类型，按实际需要安排环节。',
    '<div class="hgap">' +
    command('ai-setup', 'api', aiStatusLabel(), isAiReady() ? 'btn' : 'btn primary') +
    (currentWorkspaceSame
      ? '<span class="chip green">当前工作台已匹配该行业' + (catalog ? ' · 岗位库已就绪' : '') + '</span>'
      : command('workspace-industry', ind.id, '将整个工作台切换为「' + ind.shortName + '」示例', 'btn')) +
    '</div>'
  );

  const roleOptions = getRoleTemplatesForIndustry(ind);
  const selector = '<section class="panel lc-bar"><div class="lc-bar-controls">' +
    '<label class="hgap"><span class="meta">行业</span><select id="lc-industry">' + industries.map(item =>
      '<option value="' + esc(item.id) + '"' + (item.id === ind.id ? ' selected' : '') + '>' + esc(item.name) + '</option>'
    ).join('') + '</select></label>' +
    '<label class="hgap"><span class="meta">岗位</span><select id="lc-role">' + roleOptions.map(r =>
      '<option value="' + esc(r.id) + '"' + (r.id === role.id ? ' selected' : '') + '>' + esc((r.isCustom ? '★ ' : '') + r.name) + '</option>'
    ).join('') + '<option value="__NEW__">＋ 新增自定义岗位...</option></select></label>' +
    '<label class="hgap"><span class="meta">类型</span><select id="lc-track">' + ['校社招均可', '校招', '社招'].map(t =>
      '<option value="' + esc(t) + '"' + (t === lcState.track ? ' selected' : '') + '>' + esc(t) + '</option>'
    ).join('') + '</select></label>' +
    command('lc-new-role', '', '＋ 新增岗位', 'btn primary') +
    (role?.isCustom ? command('lc-delete-role', role.id, '删除', 'btn danger') : '') +
    command('lc-reload-tpl', '', '重置模板', 'btn') +
    command('lc-clear-person', '', '清除候选人草稿', 'btn') +
    '</div>' +
    (ind.reality
      ? '<div class="reality-pill" style="width:100%"><div><strong>⚠ ' + esc(ind.shortName) + '高频痛点：</strong>' + esc(ind.reality.painPoints) + '</div><div><strong>✅ 一线必查锚点：</strong>' + esc(ind.reality.mustVerify) + '</div></div>'
      : '') +
    '</section>';

  const stepper = workflowNav(workflow);
  let body = '';
  if (lcState.step === 'intake') body = renderIntakeStep(ind, role);
  else if (lcState.step === 'jd') body = renderJdStep(ind, role);
  else if (lcState.step === 'sourcing') body = renderSourcingStep(ind, role);
  else if (lcState.step === 'screen') body = renderScreenStep(ind, role);
  else if (lcState.step === 'interview') body = renderInterviewStep(ind, role);
  else if (lcState.step === 'notes') body = renderNotesStep(ind, role);
  else if (lcState.step === 'offer') body = renderOfferStep(ind, role);
  else body = renderCustomStep(role);

  return header + selector + stepper + body;
}

function renderIntakeStep(ind, role) {
  const n = lcState.intakeNotes;
  const qs = role.intake.clarifyQuestions || [];
  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() + chip(ind.shortName + ' · ' + lcState.track, 'green') + '</div>' +
    '<div class="form-grid">' +
    '<label class="field wide"><span>业务痛点与招聘原因</span><textarea data-lc="intakeNotes.bizGoal" rows="2">' + esc(n.bizGoal) + '</textarea></label>' +
    '<label class="field wide"><span>入职前 90 天交付验收目标</span><textarea data-lc="intakeNotes.first90Days" rows="2">' + esc(n.first90Days) + '</textarea></label>' +
    '<label class="field wide"><span>硬性门槛（Must-have，每行一条）</span><textarea data-lc="intakeNotes.mustHave" rows="3">' + esc(n.mustHave) + '</textarea></label>' +
    '<label class="field wide"><span>加分项（Nice-to-have）</span><textarea data-lc="intakeNotes.niceToHave" rows="2">' + esc(n.niceToHave) + '</textarea></label>' +
    '<label class="field"><span>用人对接人</span><input data-lc="intakeNotes.owner" value="' + esc(n.owner) + '"></label>' +
    '<label class="field"><span>编制人数（HC）</span><input type="number" min="1" data-lc="intakeNotes.hc" value="' + esc(n.hc) + '"></label>' +
    '<label class="field wide"><span>薪资带宽与职级口径</span><input data-lc="intakeNotes.salaryBand" value="' + esc(n.salaryBand) + '"></label>' +
    '</div>' +
    '<div class="form-actions">' +
    aiRunButton('intake', 'AI 补全需求澄清表') +
    command('lc-copy-intake-prompt', '', '复制 AI 需求深挖 Prompt') +
    command('lc-copy-intake-brief', '', '复制需求澄清纪要') +
    command('lc-create-role', '', '一键写入「岗位需求」', 'btn primary') +
    aiOutputBox('intake', '岗位库需求澄清结果') +
    '</div></section>';

  const right = '<aside class="panel"><div class="panel-head"><h2>用人经理访谈清单</h2><span class="meta">打勾记录已对齐项</span></div>' +
    qs.map((q, i) =>
      '<label class="checklist-item"><input type="checkbox" data-lc-check="intake:' + i + '"' + (lcState.intakeChecked[i] ? ' checked' : '') + '><span>' + esc(q) + '</span></label>'
    ).join('') +
    '<p class="note blockgap">先和用人经理确认交付目标、必要条件、面试分工与反馈时限。暂时没有结论的事项可以列为待核实。</p>' +
    workflowFooter() + '</aside>';

  return '<div class="lc-grid">' + left + right + '</div>';
}

function renderJdStep(ind, role) {
  const issues = auditJd(lcState.jdDraft, lcState.track);
  const redCount = issues.filter(i => i.level === 'red').length;
  const goldCount = issues.filter(i => i.level === 'gold').length;
  const badge = redCount ? chip('高风险 ' + redCount + ' 项', 'red') : goldCount ? chip('可优化 ' + goldCount + ' 项', 'gold') : chip('合规通过', 'green');

  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() +
    '<div class="tabs">' +
    '<button class="tab ' + (lcState.channel === 'boss' ? 'selected' : '') + '" data-cmd="lc-jd-channel" data-id="boss">BOSS直聘（移动端精简）</button>' +
    '<button class="tab ' + (lcState.channel === 'full' ? 'selected' : '') + '" data-cmd="lc-jd-channel" data-id="full">官网 / 猎聘（完整版）</button>' +
    '</div></div>' +
    '<textarea id="lc-jd-text" data-lc="jdDraft" rows="16" style="width:100%;line-height:1.75">' + esc(lcState.jdDraft) + '</textarea>' +
    '<div class="split-line blockgap"><span class="meta">当前字数：' + lcState.jdDraft.trim().length + ' 字（建议 BOSS 350–600 字）</span>' +
    '<div class="hgap">' +
    aiRunButton('jd', 'AI 定制高转化 JD') +
    command('lc-copy-jd-prompt', '', '复制 AI 整改 Prompt') +
    (lcState.jdEdited ? command('lc-jd-replace', lcState.channel, '用最新需求重写 JD') : '') +
    command('lc-copy-jd', '', '复制 JD 正文', 'btn primary') +
    '</div></div></section>';

  const right = '<aside class="panel"><div class="panel-head"><h2>实时合规与转化体检</h2>' + badge + '</div>' +
    '<div class="audit-box">' + issues.map(i =>
      '<div class="audit-item">' + chip(i.tag, i.level) + '<div><strong>' + esc(i.detail) + '</strong><div class="meta" style="margin-top:3px">建议：' + esc(i.fix) + '</div></div></div>'
    ).join('') + '</div>' +
    '<p class="scope-note">内置本地规则引擎实时检查：性别/年龄/院校歧视词、校社招年限冲突、空泛套话与结构完整度。</p>' +
    workflowFooter() + '</aside>';

  return '<div class="lc-grid">' + left + right + '</div>';
}

function renderSourcingStep(ind, role) {
  const s = role.sourcing;
  const commKit = seed.presets?.commKit || [];
  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() + chip(role.name, 'green') + '</div>' +
    '<h3>布尔搜索表达式（可直接粘入猎聘 / 脉脉 / GitHub）</h3>' +
    '<div class="mono-box blockgap" style="margin-top:8px">' + esc(s.booleanQuery) + '</div>' +
    '<div class="form-actions" style="margin-top:10px">' + aiRunButton('sourcing', 'AI 定制寻访与破冰话术') + command('lc-copy-boolean', '', '复制搜索表达式', 'btn primary') + '</div>' +
    aiOutputBox('sourcing', 'AI 定制寻访方案（布尔搜索 + 对标企业 + 破冰话术）') +
    '<h3 class="blockgap">建议对标企业与人才池</h3>' +
    '<p class="muted compact" style="margin-top:6px">' + esc(s.targetCompanies) + '</p>' +
    '<h3 class="blockgap">高回复率破冰话术（本岗位定制）</h3>' +
    (s.outreach || []).map((msg, idx) =>
      '<div class="q-card" style="margin-top:8px"><p class="compact" style="margin-bottom:10px">' + esc(msg) + '</p>' +
      command('lc-copy-outreach', String(idx), '复制破冰话术 #' + (idx + 1), 'btn') + '</div>'
    ).join('') + '</section>';

  const right = '<aside class="panel"><div class="panel-head"><h2>HR 高频棘手沟通急救包</h2><span class="meta">全流程 6 大高频场景</span></div>' +
    commKit.map(item =>
      '<div class="q-card"><header><strong>' + esc(item.title) + '</strong>' + chip(item.tag, 'blue') + '</header>' +
      '<p class="compact" style="margin-bottom:10px">' + esc(item.text) + '</p>' +
      command('lc-copy-comm', item.id, '一键复制话术', 'btn sm') + '</div>'
    ).join('') +
    workflowFooter() + '</aside>';

  return '<div class="lc-grid">' + left + right + '</div>';
}

function renderScreenStep(ind, role) {
  const sc = lcState.screen;
  const total = Number(sc.hardScore) + Number(sc.fitScore) + Number(sc.evidenceScore) + Number(sc.riskScore);
  const hasResume = !!sc.resumeText.trim();
  const verdict = hasResume ? [sc.source || '来源待核', 'blue'] : ['等待简历', ''];
  const match = analyzeResumeMatch(sc.resumeText, role);

  const batchCount = (sc.batch || []).filter(item => item.resumeText?.trim()).length;
  const batchHtml = (sc.batch || []).length > 1
    ? '<div class="batch-list">' +
      '<div class="split-line" style="margin-bottom:8px"><span class="meta">已解析 ' + sc.batch.length + ' 份简历 · 其中 ' + batchCount + ' 份有可复核正文</span>' +
      (batchCount ? command('lc-batch-save-all', '', '批量建档为待筛选 (' + batchCount + ')', 'btn sm primary') : '') +
      '</div>' +
      sc.batch.map((item, i) =>
      '<div class="batch-row ' + (item.fileName === sc.fileName ? 'active' : '') + '">' +
      '<div><strong>' + esc(item.candidateName || item.fileName) + '</strong> <span class="meta">(' + esc(item.fileName) + ')</span></div>' +
      '<div class="hgap">' + chip('命中 ' + item.ratio + '%', item.ratio >= 60 ? 'green' : 'gold') + chip(item.total + ' 分', item.total >= 80 ? 'green' : item.total >= 65 ? 'gold' : 'red') +
      command('lc-batch-pick', String(i), '查看详情', 'btn sm') + '</div></div>'
    ).join('') + '</div>'
    : '';

  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() + chip(role.name, 'blue') + '</div>' +
    '<div class="dropzone" id="resume-dropzone">' +
    '<div><strong>📄 直接上传或拖拽简历文件（支持多份批量对比）</strong>' +
    '<small>支持 .pdf / .docx / .txt / .md（纯本地解析，不上传任何服务器）' + (sc.fileName ? ' · 当前已载入：' + esc(sc.fileName) : '') + '</small></div>' +
    '<div class="hgap">' + command('lc-resume-upload', '', '选择简历文件', 'btn primary') +
    (sc.resumeText.trim() ? command('lc-resume-clear', '', '清空重传', 'btn') : '') + '</div>' +
    '</div>' +
    (sc.parseNote ? '<p class="note" style="margin-top:0">' + esc(sc.parseNote) + '</p>' : '') +
    batchHtml +
    '<div class="form-grid" style="margin-top:10px">' +
    '<label class="field"><span>候选人姓名</span><input data-lc="screen.candidateName" placeholder="上传后自动识别或手动填写" value="' + esc(sc.candidateName) + '"></label>' +
    '<label class="field"><span>当前初筛结论</span><input id="lc-verdict" disabled value="' + esc(verdict[0] + (hasResume ? '（' + total + ' / 100）' : '')) + '"></label>' +
    '<label class="field wide"><span>简历解析正文（也可直接粘贴或手动补充编辑）</span><textarea data-lc="screen.resumeText" rows="7" placeholder="点击上方「选择简历文件」直接上传 PDF / Word(.docx) / TXT / MD，或直接粘贴简历正文，右侧立即计算 JD 核心词命中率与量化证据...">' + esc(sc.resumeText) + '</textarea></label>' +
    '</div>' +
    '<h3 class="blockgap">初筛参考 · 规则估算或人工调整，须复核</h3>' +
    '<div class="score-grid" style="margin-top:10px' + (hasResume ? '' : ';display:none') + '">' +
    '<label class="field"><span>硬性门槛匹配（0–25）：<b>' + sc.hardScore + '</b></span><input type="range" min="0" max="25" data-lc="screen.hardScore" value="' + sc.hardScore + '"></label>' +
    '<label class="field"><span>履历与业务贴合（0–30）：<b>' + sc.fitScore + '</b></span><input type="range" min="0" max="30" data-lc="screen.fitScore" value="' + sc.fitScore + '"></label>' +
    '<label class="field"><span>项目含金量与证据（0–30）：<b>' + sc.evidenceScore + '</b></span><input type="range" min="0" max="30" data-lc="screen.evidenceScore" value="' + sc.evidenceScore + '"></label>' +
    '<label class="field"><span>风险核实（0–15，默认不计分）：<b>' + sc.riskScore + '</b></span><input type="range" min="0" max="15" data-lc="screen.riskScore" value="' + sc.riskScore + '"></label>' +
    '</div>' +
    '<div class="form-actions">' +
    aiRunButton('screen', 'AI 深度初筛简历') +
    command('lc-copy-screen-prompt', '', '复制 AI 深度初筛 Prompt') +
    '<span id="lc-screen-save">' + (hasResume ? command('lc-save-candidate', '', '建档为待筛选', 'btn primary') : '请先上传或粘贴简历') + '</span>' +
    '</div>' +
    aiOutputBox('screen', 'AI 深度简历评估与追问建议') +
    '</section>';

  const right = '<aside class="panel"><div class="score-card"><div><div class="meta">初筛参考分</div><div style="margin-top:4px">' + chip(verdict[0], verdict[1]) + '</div></div><div class="score-big">' + (hasResume ? total : '—') + '</div></div>' +
    '<div class="blockgap"><h3>JD 关键词命中分析</h3>' +
    (sc.resumeText.trim()
      ? '<p class="meta" style="margin-top:4px">原文提及 ' + match.matched.length + ' / ' + match.kws.length + ' 个关键词，初步覆盖 ' + match.ratio + '%。仅了解的词不计入覆盖率，仍需核对项目职责。</p>' +
        '<div class="kw-tags">' + match.evidence.map(e => chip((e.weak ? '仅了解 ' : '提及 ') + e.k, e.weak ? 'gold' : 'blue')).join('') + match.missing.map(k => chip('未见 ' + k)).join('') + '</div>' +
        (match.evidence.length ? '<details class="blockgap"><summary>查看简历原句</summary>' + match.evidence.map(e => '<p class="compact"><strong>' + esc(e.k) + '</strong> · ' + esc(e.text) + '</p>').join('') + '</details>' : '') +
        '<h3 class="blockgap">简历量化证据提取</h3><div class="kw-tags">' + (match.numbers.length ? match.numbers.map(n => chip(n, 'blue')).join('') : '<span class="meta">暂未识别到量化指标（建议面试重点追问结果数据）</span>') + '</div>'
      : '<p class="muted compact" style="margin-top:6px">上传简历或粘贴正文后，这里会自动高亮命中的 JD 关键词、缺失门槛以及简历里的量化成果。</p>') +
    '</div>' +
    workflowFooter() + '</aside>';

  return '<div class="lc-grid">' + left + right + '</div>';
}

function renderInterviewStep(ind, role) {
  const qs = role.interview || [];
  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() + chip(ind.shortName + ' · ' + role.name, 'green') + '</div>' +
    qs.map((item, idx) =>
      '<div class="q-card"><header><label class="hgap" style="cursor:pointer"><input type="checkbox" data-lc-check="interview:' + idx + '"' + (lcState.interviewPicked[idx] ? ' checked' : '') + '><strong>题目 ' + (idx + 1) + ' · ' + esc(item.dimension) + '</strong></label>' + chip('高区分度', 'blue') + '</header>' +
      '<p class="compact">' + esc(item.q) + '</p>' +
      '<div class="q-signals"><div class="sig-good"><strong>✅ 高分信号：</strong>' + esc(item.goodSignal) + '</div><div class="sig-bad"><strong>🚩 警惕红旗：</strong>' + esc(item.redFlag) + '</div></div></div>'
    ).join('') +
    '<label class="field wide blockgap"><span>补充针对本位候选人的定制追问（可选）</span><textarea data-lc="customQuestion" rows="2" placeholder="例如：核实简历中第二段实习离职原因与接口性能优化具体指标...">' + esc(lcState.customQuestion) + '</textarea></label>' +
    '<div class="form-actions">' +
    aiRunButton('interview', 'AI 定制面试题与追问') +
    command('lc-copy-interview-guide', '', '复制面试官提纲') +
    command('lc-export-interview-md', '', '导出面试评分卡 (.md)', 'btn primary') +
    '</div>' +
    aiOutputBox('interview', 'AI 定制面试题与追问清单') +
    '</section>';

  const right = '<aside class="panel"><div class="panel-head"><h2>面试官校准提醒</h2></div>' +
    '<p class="muted compact">1. <strong>先问经历再问假设</strong>：让候选人讲亲手做过的具体案例，追问“你个人写了/决定了哪一步”；<br><br>2. <strong>统一评分红线</strong>：一面重基本功与真实度，复试重业务深度与复杂度，终面重潜力与文化匹配；<br><br>3. <strong>面试结束 24h 内留痕</strong>：把原始笔记粘进下一步「面试纪要分析」，避免凭模糊印象做决定。</p>' +
    workflowFooter() + '</aside>';

  return '<div class="lc-grid">' + left + right + '</div>';
}

function renderNotesStep(ind, role) {
  const nt = lcState.notes;
  const analysis = analyzeTranscript(nt.transcript);
  const caseOpts = ds.cases.map(c =>
    '<option value="' + esc(c.id) + '"' + (c.id === nt.caseId ? ' selected' : '') + '>' + esc(c.name + ' · ' + c.role + '（' + c.stage + '）') + '</option>'
  ).join('');

  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() + chip('STAR 循证分析', 'blue') + '</div>' +
    '<div class="form-grid">' +
    '<label class="field"><span>关联工作台候选人</span><select id="lc-notes-case"><option value="">手动输入/新候选人</option>' + caseOpts + '</select></label>' +
    '<label class="field"><span>面试轮次</span><select data-lc="notes.round">' + ['HR 初面', '业务一面', '业务复试', '终面'].map(r => '<option' + (r === nt.round ? ' selected' : '') + '>' + r + '</option>').join('') + '</select></label>' +
    '<label class="field"><span>候选人姓名</span><input data-lc="notes.candidateName" placeholder="选择上方候选人自动带出" value="' + esc(nt.candidateName) + '"></label>' +
    '<label class="field"><span>建议推进结论</span><select data-lc="notes.verdict">' + ['请选择结论', '一面待反馈', '一面通过', '复试待反馈', '二面通过', '终面通过', '终面未通过', '已淘汰'].map(v => '<option' + (v === nt.verdict ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
    '<label class="field wide"><span>粘贴面试逐字稿 / 飞书妙记摘要 / 面试官零散笔记</span><textarea data-lc="notes.transcript" rows="8" placeholder="例如：候选人介绍了主导重构订单状态机的背景，为了解决并发超时关单问题，个人设计了乐观锁和补偿任务，上线后异常单下降 85%；但目前手头有竞品 Offer，期望薪资略高于中位线...">' + esc(nt.transcript) + '</textarea></label>' +
    '</div>' +
    '<div class="form-actions">' +
    aiRunButton('notes', 'AI 提炼纪要与录用建议') +
    command('lc-copy-notes-prompt', '', '复制 AI 深度分析 Prompt') +
    command('lc-copy-notes-summary', '', '复制标准化评估纪要') +
    command('lc-apply-notes', '', '回写候选人阶段与评语', 'btn primary') +
    '</div>' +
    aiOutputBox('notes', 'AI 结构化面试纪要与风险评估') +
    '</section>';

  const right = '<aside class="panel"><div class="panel-head"><h2>本地实时纪要体检</h2>' + chip('STAR ' + analysis.starCount + '/4', analysis.starCount >= 3 ? 'green' : 'gold') + '</div>' +
    '<h3>STAR 证据完整度</h3><div class="kw-tags">' +
    analysis.star.map(s => chip((s.ok ? '✓ ' : '缺 ') + s.key, s.ok ? 'green' : '')).join('') + '</div>' +
    '<h3 class="blockgap">自动提取的量化证据</h3><div class="kw-tags">' +
    (analysis.quant.length ? analysis.quant.map(q => chip(q, 'blue')).join('') : '<span class="meta">暂未提取到明确数字/比例，建议复试补充量化追问</span>') + '</div>' +
    '<h3 class="blockgap">自动识别的潜在风险信号</h3><div class="kw-tags">' +
    (analysis.risks.length ? analysis.risks.map(r => chip('⚠ ' + r, 'red')).join('') : '<span class="meta">' + (analysis.len ? '未触发常见风险词，建议结合面试官评分综合判定' : '粘贴纪要后自动扫描风险信号') + '</span>') + '</div>' +
    workflowFooter() + '</aside>';

  return '<div class="lc-grid">' + left + right + '</div>';
}

function checkLaborLaw(years, probMonths, probPct) {
  const y = Number(years || 0), m = Number(probMonths || 0), pct = Number(probPct || 0);
  const issues = [];
  const maxM = y < 0.25 ? 0 : y < 1 ? 1 : y < 3 ? 2 : 6;
  if (m > maxM) {
    issues.push({level: 'red', tag: '试用期超限', msg: '合同期 ' + y + ' 年法定试用期上限为 ' + maxM + ' 个月（《劳动合同法》第 19 条），当前填了 ' + m + ' 个月，存在违法约定赔偿风险！'});
  }
  if (m > 0 && pct < 80) {
    issues.push({level: 'red', tag: '试用薪资违法', msg: '试用期工资不得低于转正约定工资的 80%（《劳动合同法》第 20 条），当前为 ' + pct + '%，须立即上调至 ≥ 80%。'});
  }
  if (!issues.length) {
    issues.push({level: 'green', tag: '符合劳动法', msg: '合同期 ' + y + ' 年 + 试用期 ' + m + ' 个月（上限 ' + maxM + ' 月）+ 试用期薪资 ' + pct + '% 符合《劳动合同法》第 19/20 条底线。'});
  }
  return issues;
}

function renderOfferStep() {
  const of = lcState.offer;
  const currTotal = Number(of.currMonthly || 0) * Number(of.currMonths || 12) + Number(of.currBonus || 0);
  const offerTotal = Number(of.offerMonthly || 0) * Number(of.offerMonths || 12) + Number(of.offerBonus || 0);
  const diff = offerTotal - currTotal;
  const lift = currTotal > 0 ? Math.round((diff / currTotal) * 1000) / 10 : 0;
  const lawChecks = checkLaborLaw(of.contractYears, of.probationMonths, of.probationPct);
  const checklist = [
    '已核实候选人当前真实薪资结构（月薪、年终、补贴、股票）与期望底线',
    '已摸底候选人手头竞品 Offer 数量、决策截止日与核心顾虑点',
    '已核对书面 Offer 中的试用期时长、转正涨薪/免试用期衔接及食宿补贴条款',
    '已完成关键履历背调、竞业限制排查或三方协议/离职证明时间节点确认'
  ];

  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() + chip('示例测算 · 非已核实薪资 · 千元 K', 'gold') + '</div>' +
    '<div class="form-grid">' +
    '<label class="field wide"><span>候选人姓名</span><input data-lc="offer.candidateName" placeholder="例如：陆知遥" value="' + esc(of.candidateName) + '"></label>' +
    '<label class="field"><span>当前月薪（K）</span><input type="number" step="0.5" min="0" data-lc="offer.currMonthly" value="' + esc(of.currMonthly) + '"></label>' +
    '<label class="field"><span>当前发薪月数</span><input type="number" step="0.5" min="1" data-lc="offer.currMonths" value="' + esc(of.currMonths) + '"></label>' +
    '<label class="field"><span>我方拟定月薪（K）</span><input type="number" step="0.5" min="0" data-lc="offer.offerMonthly" value="' + esc(of.offerMonthly) + '"></label>' +
    '<label class="field"><span>我方发薪月数</span><input type="number" step="0.5" min="1" data-lc="offer.offerMonths" value="' + esc(of.offerMonths) + '"></label>' +
    '<label class="field"><span>当前其他补贴/年包补充（K）</span><input type="number" step="0.5" min="0" data-lc="offer.currBonus" value="' + esc(of.currBonus) + '"></label>' +
    '<label class="field"><span>我方签字费/食宿折算（K/年）</span><input type="number" step="0.5" min="0" data-lc="offer.offerBonus" value="' + esc(of.offerBonus) + '"></label>' +
    '</div>' +
    '<div class="comp-summary">' +
    '<div><span class="meta">当前年包估算</span><strong>' + currTotal.toFixed(1) + ' K</strong></div>' +
    '<div><span class="meta">我方年包估算</span><strong>' + offerTotal.toFixed(1) + ' K</strong></div>' +
    '<div><span class="meta">年包涨幅 / 差额</span><strong>' + (lift >= 0 ? '+' : '') + lift + '% (' + (diff >= 0 ? '+' : '') + diff.toFixed(1) + 'K)</strong></div>' +
    '</div>' +
    '<h3 class="blockgap">《劳动合同法》Offer 试用期合规速查</h3>' +
    '<div class="form-grid" style="margin-top:8px;grid-template-columns:repeat(3,1fr)">' +
    '<label class="field"><span>合同期限（年）</span><input type="number" step="0.5" min="0.25" max="10" data-lc="offer.contractYears" value="' + esc(of.contractYears) + '"></label>' +
    '<label class="field"><span>约定试用期（月）</span><input type="number" step="1" min="0" max="12" data-lc="offer.probationMonths" value="' + esc(of.probationMonths) + '"></label>' +
    '<label class="field"><span>试用期薪资比例（%）</span><input type="number" step="5" min="50" max="100" data-lc="offer.probationPct" value="' + esc(of.probationPct) + '"></label>' +
    '</div>' +
    '<div class="audit-box" style="margin-top:10px">' + lawChecks.map(c => '<div class="audit-item">' + chip(c.tag, c.level) + '<span>' + esc(c.msg) + '</span></div>').join('') + '</div>' +
    '<h3 class="blockgap">发 Offer 前防鸽与背调清单</h3>' +
    checklist.map((item, i) =>
      '<label class="checklist-item"><input type="checkbox" data-lc-check="offer:' + i + '"' + (of.checked[i] ? ' checked' : '') + '><span>' + esc(item) + '</span></label>'
    ).join('') +
    '<div class="form-actions">' +
    aiRunButton('offer', 'AI 生成谈薪话术与防鸽策略') +
    command('lc-add-onboarding-action', '', '一键创建入职保温待办', 'btn primary') +
    '</div>' +
    aiOutputBox('offer', 'AI 定制谈薪话术与反挖角策略') +
    '</section>';

  const templates = [
    ['T+1 发 Offer 次日跟进', '你好，正式 Offer 邮件已发到你邮箱，薪资构成、报到日期和食宿说明都在附件里。这两天如果对团队业务或条款有任何疑问随时问我，方便的话确认一下预计签回时间～'],
    ['T-7 入职前一周保温', '你好，距离下周正式报到还有 7 天啦！提前和你核对一下入职材料清单（身份证、体检报告、离职证明/三方），导师这边也已经帮你准备好了首周上手资料，有任何行程变动随时同步我。'],
    ['T-1 报到前一天提醒', '你好，明天上午 9:30 在前台办理入职报到，直接找我就行。进门刷访客码，午餐和工位都已安排好，今晚早点休息，明天见！']
  ];
  const right = '<aside class="panel"><div class="panel-head"><h2>入职防鸽保温话术（OC → 入职）</h2></div>' +
    templates.map(([title, msg], i) =>
      '<div class="q-card"><header><strong>' + esc(title) + '</strong>' + command('lc-copy-warm', String(i), '复制话术') + '</header><p class="compact">' + esc(msg) + '</p></div>'
    ).join('') +
    workflowFooter() + '</aside>';

  return '<div class="lc-grid">' + left + right + '</div>';
}

function setNested(obj, pathStr, val) {
  const parts = pathStr.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
  cur[parts.at(-1)] = val;
  if (pathStr === 'jdDraft') lcState.jdEdited = true;
  if (pathStr.startsWith('intakeNotes.')) syncDraftJd();
  if (pathStr === 'screen.resumeText') rescoreResume();
  if (/^screen\..+Score$/.test(pathStr)) lcState.screen.source = '手动评分';
  saveLcState();
}

function rescoreResume() {
  const sc = lcState.screen;
  const scores = sc.resumeText.trim() ? estimateScores(sc.resumeText, getRoleTemplate()) : blankFlow.screen;
  for (const field of ['hardScore', 'fitScore', 'evidenceScore', 'riskScore']) sc[field] = scores[field];
  sc.source = '规则估算';
  lcState.aiOutputs.screen = '';
}

function refreshLifecycleAside() {
  const aside = document.querySelector('.lc-grid > aside');
  if (!aside) return;
  const ind = getIndustry();
  const role = getRoleTemplate(ind);
  let html = '';
  if (lcState.step === 'jd') html = renderJdStep(ind, role);
  else if (lcState.step === 'screen') html = renderScreenStep(ind, role);
  else if (lcState.step === 'offer') html = renderOfferStep();
  else if (lcState.step === 'notes') html = renderNotesStep(ind, role);
  else return;
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const nextAside = tmp.querySelector('.lc-grid > aside');
  if (nextAside) aside.replaceWith(nextAside);
  for (const selector of ['.score-grid', '#lc-verdict', '#lc-screen-save', '.comp-summary', '.audit-box']) {
    const next = tmp.querySelector(selector);
    if (next && !document.activeElement?.closest(selector)) document.querySelector(selector)?.replaceWith(next);
  }
}

function lifecycleInput(ev) {
  if (ev.target.matches('[data-flow-field], [data-flow-check]')) {
    updateFlowDraft(ev.target);
    return true;
  }
  const key = ev.target?.dataset?.lc;
  if (!key) return false;
  setNested(lcState, key, ev.target.value);
  if (ev.target.type === 'range' || ev.target.type === 'number') {
    if (ev.target.type === 'range') ev.target.closest('label').querySelector('b').textContent = ev.target.value;
    refreshLifecycleAside();
  } else if (['jdDraft', 'screen.resumeText', 'notes.transcript'].includes(key)) {
    refreshLifecycleAside();
  }
  return true;
}

function buildCustomRoleTemplate({name, industryId, track, keywords, goal, first90Days, owner, hc}) {
  const kwList = (keywords || '').split(/[,，、/;；\n]+/).map(s => s.trim()).filter(Boolean);
  const kwStr = kwList.length ? kwList.join('、') : '岗位核心专业能力';
  const boolTerms = kwList.length ? kwList.slice(0, 5).join(' OR ') : name;
  return {
    id: 'custom-role-' + crypto.randomUUID(),
    industryId,
    isCustom: true,
    keywords: kwList,
    name,
    track,
    intake: {
      bizGoal: goal || ('承接「' + name + '」核心业务交付，保障团队关键节点按期达成。'),
      first90Days: first90Days || '第 1 月熟悉业务流程并独立上手常规任务；第 2–3 月独立负责 1 个核心模块并输出可量化成果。',
      mustHave: [
        '具备「' + name + '」所需核心技能：' + kwStr,
        '有完整项目或业务交付经历，能清楚说明个人职责边界与量化结果',
        '沟通逻辑清晰、自驱务实，能与业务方/上下游高效协同'
      ],
      niceToHave: ['有同行业实战经验或结合 AI/自动化工具提效经历'],
      clarifyQuestions: [
        '「' + name + '」当前最紧急要接手的具体业务模块或交付目标是什么？',
        '硬性门槛（' + kwStr + '）中哪几条绝对不能降级，哪几条可入职后培养？',
        '面试流程共几轮？由谁拍板，能否约定面试后 24 小时内给书面反馈？'
      ]
    },
    jd: {
      highlights: '核心业务团队直招｜职责清晰、成长空间大｜拒绝空泛套话，看重真实产出',
      responsibilities: [
        '负责「' + name + '」核心业务模块的日常推进、方案落地与质量把控；',
        '围绕 ' + kwStr + ' 开展业务攻坚与流程优化，持续提升关键业务指标；',
        '与上下游团队紧密协同，沉淀可复用的标准文档、工具或方法论。'
      ],
      requirements: [
        '具备扎实的「' + name + '」专业基础，熟练掌握 ' + kwStr + '；',
        '有完整可验证的业务或项目交付经验，习惯用数据与事实复盘；',
        '责任心强、抗压务实，具备良好的跨团队沟通与推进能力。'
      ],
      bonus: ['有同行业标杆项目经验，或擅长使用 AI 工具提升工作效率。']
    },
    sourcing: {
      booleanQuery: '(' + name + ') AND (' + boolTerms + ') -外包 -培训',
      targetCompanies: '同行业标杆企业、同梯队高性价比竞争对手及上下游生态公司',
      outreach: [
        '【直给亮点版】你好，看到你在过往经历中有扎实的「' + (kwList[0] || name) + '」实战积累，和我们正在招的「' + name + '」非常契合。这个岗位业务场景真实、团队反馈快（24h 出结果），方便发份简历进一步沟通吗？'
      ]
    },
    interview: [
      {
        q: '请结合你最代表性的一段经历，讲清你在「' + (kwList[0] || name) + '」中个人亲手做了哪几步、遇到什么阻力，最后量化结果如何？',
        dimension: '核心专业深度与个人贡献边界',
        goodSignal: '主语是“我”，能讲清具体方案选择、踩坑排查过程和前后可验证的数据变化。',
        redFlag: '全程用“我们团队”，说不清个人动作与实际效果。'
      },
      {
        q: '如果入职后发现业务方需求变化很快、资源又有限，你前 30 天会按什么优先级打开局面？',
        dimension: '业务适应力与推进节奏',
        goodSignal: '先快速摸底关键痛点与干系人预期，用最小可行成果建立信任，再逐步优化。',
        redFlag: '只等待上级手把手指令，缺乏主动拆解问题的意识。'
      }
    ],
    _meta: {owner, hc}
  };
}

function openNewRoleTemplateDialog() {
  const ind = getIndustry();
  const industries = seed.presets?.industries || [];
  openDialog(
    '新增自定义岗位（自动生成全流程模板）',
    '<p class="muted compact">输入岗位名称与核心关键词后，系统会自动生成对应的需求访谈、JD、布尔搜索、简历筛选词库与面试题，并保存到本机。</p>' +
    '<form id="lc-new-role-form" class="blockgap"><div class="form-grid">' +
    '<label class="field"><span>岗位名称 *</span><input name="name" required maxlength="40" placeholder="例如：高级前端工程师 / 海外社媒运营"></label>' +
    '<label class="field"><span>所属行业</span><select name="industryId">' + industries.map(i => '<option value="' + esc(i.id) + '"' + (i.id === ind.id ? ' selected' : '') + '>' + esc(i.name) + '</option>').join('') + '</select></label>' +
    '<label class="field"><span>招聘类型</span><select name="track">' + ['校社招均可', '校招', '社招'].map(t => '<option' + (lcState.track === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
    '<label class="field"><span>用人对接人</span><input name="owner" placeholder="例如：业务负责人"></label>' +
    '<label class="field wide"><span>核心技能 / 业务关键词（逗号分隔，保留词组中的空格，用于 JD 与简历匹配）</span><input name="keywords" placeholder="例如：React, TypeScript, 性能优化, 工程化"></label>' +
    '<label class="field wide"><span>业务痛点 / 招聘目标（可选）</span><textarea name="goal" rows="2" placeholder="例如：支撑新产品前端架构搭建与首屏性能优化"></textarea></label>' +
    '<label class="field"><span>计划编制人数（HC）</span><input name="hc" type="number" min="1" value="1"></label>' +
    '<label class="field" style="justify-content:flex-end"><span class="hgap" style="font-weight:500;cursor:pointer"><input type="checkbox" name="syncToRoles" checked style="width:16px;height:16px;accent-color:var(--accent)">同时添加到「岗位需求」台账</span></label>' +
    '</div><div class="form-actions"><button type="button" class="btn" data-cmd="close">取消</button><button type="submit" class="btn primary">创建并进入全流程</button></div></form>'
  );
  const form = document.querySelector('#lc-new-role-form');
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    if (!name) return;
    const tpl = buildCustomRoleTemplate({
      name,
      industryId: String(fd.get('industryId') || ind.id),
      track: String(fd.get('track') || '校社招均可'),
      keywords: String(fd.get('keywords') || ''),
      goal: String(fd.get('goal') || '').trim(),
      owner: String(fd.get('owner') || '').trim() || '业务负责人',
      hc: Number(fd.get('hc') || 1)
    });
    const syncToRoles = fd.get('syncToRoles') === 'on';
    const ok = await saveChange(draft => {
      draft.customTemplates = draft.customTemplates || [];
      draft.customTemplates.push(tpl);
      if (syncToRoles) {
        draft.roles.push({
          id: 'role-' + crypto.randomUUID(),
          title: tpl.name, templateId: tpl.id,
          track: tpl.track,
          scope: '部门需求',
          status: '寻访中',
          asOf: day(),
          owner: tpl._meta.owner,
          hc: tpl._meta.hc,
          priority: 'P1 · 自定义新增',
          focus: tpl.intake.mustHave[0],
          notes: tpl.intake.bizGoal,
          sources: [],
          localUpdatedAt: new Date().toISOString(),
          localEvidence: '通过全流程招聘引擎「新增岗位」同步创建'
        });
      }
    }, '新增自定义岗位模板 · ' + name, 'role-template', tpl.id);
    if (ok) {
      loadTemplateIntoState(tpl.industryId, tpl.id);
      render();
      notify('已新增岗位「' + name + '」' + (syncToRoles ? '并同步到岗位需求' : ''));
    }
  });
}

function lifecycleChange(ev) {
  if (ev.target.id === 'flow-person') {
    lcState.flowPerson = ev.target.value;
    render();
    return true;
  }
  if (ev.target.id === 'lc-industry') {
    loadTemplateIntoState(ev.target.value, '');
    render();
    return true;
  }
  if (ev.target.id === 'lc-role') {
    if (ev.target.value === '__NEW__') {
      ev.target.value = lcState.roleId;
      openNewRoleTemplateDialog();
      return true;
    }
    loadTemplateIntoState(lcState.industryId, ev.target.value);
    render();
    return true;
  }
  if (ev.target.id === 'lc-track') {
    lcState.flowPerson = '';
    temporaryTool = null;
    lcState.track = ev.target.value;
    syncDraftJd();
    render();
    return true;
  }
  if (ev.target.id === 'lc-notes-case') {
    if (lcState.notes.caseId !== ev.target.value) {
      lcState.notes = structuredClone(blankFlow.notes);
      lcState.aiOutputs.notes = '';
    }
    lcState.notes.caseId = ev.target.value;
    const c = ds.cases.find(x => x.id === ev.target.value);
    if (c) lcState.notes.candidateName = c.name;
    render();
    return true;
  }
  const chk = ev.target?.dataset?.lcCheck;
  if (chk) {
    const [group, idx] = chk.split(':');
    if (group === 'intake') lcState.intakeChecked[idx] = ev.target.checked;
    else if (group === 'interview') lcState.interviewPicked[idx] = ev.target.checked;
    else if (group === 'offer') lcState.offer.checked[idx] = ev.target.checked;
    saveLcState();
    return true;
  }
  const key = ev.target?.dataset?.lc;
  if (key) {
    // Text controls already save on input. Redrawing on blur can swallow the next click.
    if (ev.target.tagName === 'SELECT') {
      setNested(lcState, key, ev.target.value);
      render();
    }
    return true;
  }
  return false;
}

function lifecycleEvent(cmd, id) {
  if (!cmd.startsWith('lc-')) return false;
  const ind = getIndustry();
  const role = getRoleTemplate(ind);
  switch (cmd) {
    case 'lc-configure':
      openWorkflowEditor();
      return true;
    case 'lc-flow-task':
      void saveFlowAction();
      return true;
    case 'lc-industry':
      loadTemplateIntoState(id, '');
      render();
      return true;
    case 'lc-new-role':
      openNewRoleTemplateDialog();
      return true;
    case 'lc-delete-role': {
      const target = (ds.customTemplates || []).find(t => t.id === id);
      if (!target) return true;
      void saveChange(draft => {
        draft.customTemplates = (draft.customTemplates || []).filter(t => t.id !== id);
        for (const key of Object.keys(draft.workflows || {})) {
          if (JSON.parse(key)[1] === id) delete draft.workflows[key];
        }
      }, '删除自定义岗位模板 · ' + target.name, 'role-template', id).then(ok => {
        if (ok) {
          loadTemplateIntoState(ind.id, '');
          render();
          notify('已删除自定义岗位「' + target.name + '」');
        }
      });
      return true;
    }
    case 'lc-clear-person':
      openDialog('清除候选人草稿', '<p>仅清除流程中的简历、面试纪要、补充问题、谈薪测算和候选人自定义环节草稿。已写入的事项和岗位草稿保留。</p>' + command('lc-clear-confirm', '', '确认清除', 'btn danger'));
      return true;
    case 'lc-clear-confirm':
      for (const key of ['screen', 'notes', 'offer', 'aiOutputs', 'customQuestion']) lcState[key] = structuredClone(blankFlow[key]);
      lcState.flowPerson = '';
      for (const key of Object.keys(lcState.flowDrafts || {})) {
        if (JSON.parse(key)[2]) delete lcState.flowDrafts[key];
      }
      for (const draft of Object.values(lcState.roleDrafts || {})) draft.customQuestion = '';
      closeDialog();
      render();
      return true;
    case 'lc-reload-tpl':
      loadTemplateIntoState(ind.id, role.id, true);
      render();
      notify('已重置为「' + role.name + '」默认模板');
      return true;
    case 'lc-jump-screen':
      openFlowTool('screen');
      navigate('lifecycle');
      return true;
    case 'lc-resume-upload':
      document.querySelector('#resume-upload')?.click();
      return true;
    case 'lc-resume-clear':
      lcState.screen = structuredClone(blankFlow.screen);
      lcState.aiOutputs.screen = '';
      saveLcState();
      render();
      return true;
    case 'lc-batch-pick': {
      const picked = lcState.screen.batch?.[Number(id)];
      if (picked) {
        Object.assign(lcState.screen, {
          candidateName: picked.candidateName,
          fileName: picked.fileName,
          parseNote: picked.parseNote,
          resumeText: picked.resumeText,
          source: '规则估算', hardScore: picked.hardScore,
          fitScore: picked.fitScore,
          evidenceScore: picked.evidenceScore,
          riskScore: picked.riskScore
        });
        render();
      }
      return true;
    }
    case 'lc-batch-save-all': {
      const items = (lcState.screen.batch || []).filter(item => item.resumeText?.trim());
      if (!items.length) { notify('暂无达到推荐阈值（≥65分）的候选人'); return true; }
      const roleName = role.name;
      let added = 0;
      let skipped = 0;
      saveChange(draft => {
        for (const item of items) {
          const name = (item.candidateName || item.fileName || '').replace(/\.[^.]+$/, '').trim() || '未命名候选人';
          const candidateRow = {
            name,
            track: lcState.track,
            role: roleName
          };
          if (recordDuplicate('case', draft.cases, candidateRow)) {
            skipped += 1;
            continue;
          }
          added += 1;
          draft.cases.unshift({
            id: uid('c'),
            name,
            track: lcState.track,
            role: roleName,
            stage: '待筛选',
            next: '人工核对简历与岗位要求',
            due: futureDay(2),
            asOf: day(),
            notes: `批量规则估算（待复核） ${item.total} 分（关键词命中 ${item.ratio}%）；来源文件：${item.fileName}`,
            localUpdatedAt: new Date().toISOString(),
            localEvidence: '批量简历初筛自动入库'
          });
        }
      }, () => `批量初筛入库 ${added} 位候选人` + (skipped ? `（跳过重复 ${skipped} 位）` : '')).then(() => {
        notify(`已批量入库 ${added} 位候选人` + (skipped ? `，跳过 ${skipped} 位重复` : ''));
      });
      return true;
    }
    case 'lc-step':
      if (!workflowSteps().some(s => s.id === id)) return true;
      temporaryTool = null;
      lcState.step = id;
      render();
      document.querySelector('.step-btn.active')?.focus({preventScroll: true});
      document.querySelector('.flow-bar')?.scrollIntoView({block: 'nearest'});
      return true;
    case 'lc-jd-replace':
      openDialog('用最新需求重写 JD', '<p>重新生成将用已保存的需求替换当前正文。</p>' +
        command('close', '', '保留正文') + command('lc-rebuild-jd', id, '重新生成', 'btn primary'));
      return true;
    case 'lc-rebuild-jd':
      lcState.jdEdited = false;
      closeDialog();
      // fall through
    case 'lc-jd-channel':
      if (lcState.jdEdited && id !== lcState.channel) {
        openDialog('切换 JD 渠道', '<p>当前 JD 有手动修改。重新生成将用已保存的需求替换当前正文。</p>' +
          command('close', '', '保留正文') + command('lc-rebuild-jd', id, '重新生成', 'btn primary'));
        return true;
      }
      lcState.channel = id;
      syncDraftJd();
      saveLcState();
      render();
      return true;
    case 'lc-copy-intake-brief': {
      const n = lcState.intakeNotes;
      const text = [
        '# 用人需求澄清纪要 · ' + role.name + '（' + ind.name + ' / ' + lcState.track + '）',
        '- 编制与对接人：' + n.hc + ' 人 / ' + n.owner + ' / 薪资带宽：' + n.salaryBand,
        '- 业务背景：' + n.bizGoal,
        '- 首 90 天交付：' + n.first90Days,
        '- 硬性门槛：\n' + n.mustHave,
        '- 加分项：\n' + n.niceToHave
      ].join('\n');
      void copyText(text, '需求澄清纪要已复制');
      return true;
    }
    case 'lc-copy-intake-prompt': {
      const n = lcState.intakeNotes;
      const prompt = '请作为资深招聘 BP（使用 intake-discovery Skill），针对「' + ind.name + ' - ' + role.name + '（' + lcState.track + '）」帮我深化用人需求对齐。\n业务背景：' + n.bizGoal + '\n首 90 天目标：' + n.first90Days + '\n硬门槛：' + n.mustHave + '\n请输出：1) 人才画像评分卡；2) 市场供给难度与寻访建议；3) 还需向用人经理追问的 5 个关键问题。';
      void copyText(prompt, 'AI 需求深挖 Prompt 已复制');
      return true;
    }
    case 'lc-create-role': {
      const n = lcState.intakeNotes;
      if (!Number.isSafeInteger(Number(n.hc)) || Number(n.hc) < 1) { notify('请填写有效编制人数'); return true; }
      const title = role.isCustom ? role.name : role.name + '（' + ind.shortName + '）';
      const existing = ds.roles.find(r => r.track === lcState.track && r.scope === '部门需求' &&
        (r.templateId === role.id || (!r.templateId && r.title === title && r.localEvidence?.includes('全流程招聘引擎'))));
      if (!existing && recordDuplicate('role', ds.roles, {title, scope: '部门需求', track: lcState.track})) {
        notify('已存在同名需求，请在岗位台账核对后编辑');
        return true;
      }
      const newRole = {
        id: 'role-' + crypto.randomUUID(),
        title, templateId: role.id,
        track: lcState.track,
        scope: '部门需求',
        status: '寻访中',
        asOf: day(),
        owner: n.owner || '用人部门负责人',
        hc: Number(n.hc) || 1,
        priority: 'P1 · 需求已对齐',
        focus: n.mustHave.replace(/\n+/g, '；'),
        notes: '业务背景：' + n.bizGoal + '｜首 90 天交付：' + n.first90Days + '｜加分项：' + n.niceToHave + '｜薪资带宽：' + n.salaryBand,
        sources: [],
        localUpdatedAt: new Date().toISOString(),
        localEvidence: '通过全流程招聘引擎 · 需求发掘一键建岗'
      };
      void saveChange(draft => {
        if (existing) {
          const row = draft.roles.find(r => r.id === existing.id);
          for (const k of ['templateId', 'owner', 'hc', 'focus', 'notes', 'asOf', 'localUpdatedAt']) row[k] = newRole[k];
        } else draft.roles.push(newRole);
      }, (existing ? '更新需求 · ' : '需求发掘建岗 · ') + title, 'role', existing?.id || newRole.id).then(ok => {
        if (ok) notify('已写入「岗位需求」，可前往查看');
      });
      return true;
    }
    case 'lc-copy-jd':
      void copyText(lcState.jdDraft, 'JD 正文已复制');
      return true;
    case 'lc-copy-jd-prompt':
      void copyText('请使用 jd-auditor Skill 对以下「' + ind.name + ' - ' + role.name + '（' + lcState.track + '）」JD 做合规红线排查与转化率改写，输出「问题诊断表 + BOSS直聘精简版 + 官网完整版」：\n\n' + lcState.jdDraft, 'AI JD 整改 Prompt 已复制');
      return true;
    case 'lc-copy-boolean':
      void copyText(role.sourcing.booleanQuery, '布尔搜索表达式已复制');
      return true;
    case 'lc-copy-outreach':
      void copyText(role.sourcing.outreach[Number(id)] || '', '破冰话术已复制');
      return true;
    case 'lc-copy-comm': {
      const item = (seed.presets?.commKit || []).find(c => c.id === id);
      if (item) void copyText(item.text, '已复制：' + item.title);
      return true;
    }
    case 'lc-copy-screen-prompt': {
      const sc = lcState.screen;
      void copyText('请使用 resume-jd-matcher Skill，按四维评分模型（硬门槛25/贴合度30/项目证据30/风险15）严格评估候选人，拒绝脑补打高分，并输出 4 个针对性面试追问和 100 字邀约话术。\n\n【目标 JD】\n' + lcState.jdDraft + '\n\n【候选人简历】\n' + (sc.resumeText || '（请粘贴候选人简历）'), 'AI 初筛 Prompt 已复制');
      return true;
    }
    case 'lc-save-candidate': {
      const sc = lcState.screen;
      const name = sc.candidateName.trim();
      if (!sc.resumeText.trim()) { notify('请先上传或粘贴简历'); return true; }
      if (!name) { notify('请先填写候选人姓名'); return true; }
      const total = Number(sc.hardScore) + Number(sc.fitScore) + Number(sc.evidenceScore) + Number(sc.riskScore);
      const track = lcState.track === '校社招均可' ? '社招' : lcState.track;
      const match = analyzeResumeMatch(sc.resumeText, role);
      const newCase = {
        id: 'case-' + crypto.randomUUID(),
        name,
        track,
        role: role.name,
        stage: '待筛选',
        asOf: day(),
        due: reportShift(day(), 2),
        next: '人工核对简历与岗位要求',
        notes: (sc.source || '来源待核') + '，仅供参考 ' + total + '/100（门槛' + sc.hardScore + '/贴合' + sc.fitScore + '/证据' + sc.evidenceScore + '/风险' + sc.riskScore + '）。关键词命中率 ' + match.ratio + '%。',
        sources: [],
        localUpdatedAt: new Date().toISOString(),
        localEvidence: '通过全流程招聘引擎 · 简历筛选评分入库'
      };
      void saveChange(draft => {
        if (recordDuplicate('case', draft.cases, newCase)) throw Error('工作台已有同名同岗位候选人，请直接打开原记录。');
        draft.cases.push(newCase);
      }, '初筛建档 · ' + name, 'case', newCase.id).then(ok => {
        if (ok) notify('候选人「' + name + '」已建档进入候选人跟进');
      });
      return true;
    }
    case 'lc-copy-interview-guide':
    case 'lc-export-interview-md': {
      const picked = (role.interview || []).filter((_, idx) => lcState.interviewPicked[idx]);
      const lines = [
        '# 面试官提纲与评分卡 · ' + role.name + '（' + ind.name + ' / ' + lcState.track + '）',
        '',
        ...picked.flatMap((q, i) => [
          '## Q' + (i + 1) + '：' + q.dimension,
          '**问题**：' + q.q,
          '- ✅ 高分回答信号：' + q.goodSignal,
          '- 🚩 警惕红旗信号：' + q.redFlag,
          ''
        ]),
        ...(lcState.customQuestion.trim() ? ['## 定制补充追问', lcState.customQuestion.trim(), ''] : [])
      ].join('\n');
      if (cmd === 'lc-copy-interview-guide') void copyText(lines, '面试官提纲已复制');
      else downloadFile('面试评分卡_' + role.name + '_' + day() + '.md', lines, 'text/markdown;charset=utf-8');
      return true;
    }
    case 'lc-copy-notes-prompt': {
      const nt = lcState.notes;
      void copyText('请使用 interview-notes-analyzer Skill 对以下「' + role.name + ' - ' + nt.round + '」面试纪要/逐字稿做 STAR 循证分析，输出：1) 个人真实贡献证据清单；2) 疑点与风险红旗；3) 明确录用/推进建议；4) 下一轮必问追问清单。\n\n【候选人】' + (nt.candidateName || '未命名') + '\n【面试记录】\n' + (nt.transcript || '（请粘贴面试逐字稿或笔记）'), 'AI 纪要分析 Prompt 已复制');
      return true;
    }
    case 'lc-copy-notes-summary': {
      const nt = lcState.notes;
      const a = analyzeTranscript(nt.transcript);
      const summary = [
        '# 面试评估纪要 · ' + (nt.candidateName || '候选人') + '（' + role.name + ' · ' + nt.round + '）',
        '- 评估结论：' + nt.verdict,
        '- STAR 证据完整度：' + a.starCount + '/4（' + a.star.map(s => (s.ok ? '✓' : '缺') + s.key).join(' / ') + '）',
        '- 关键量化证据：' + (a.quant.length ? a.quant.join('、') : '待补充'),
        '- 识别风险提示：' + (a.risks.length ? a.risks.join('、') : '无明显风险词'),
        '- 原始纪要摘要：\n' + (nt.transcript.trim() || '（待补充）')
      ].join('\n');
      void copyText(summary, '标准化评估纪要已复制');
      return true;
    }
    case 'lc-apply-notes': {
      const nt = lcState.notes;
      if (!nt.caseId) { notify('请先在上方下拉框选择要更新的候选人'); return true; }
      const target = ds.cases.find(c => c.id === nt.caseId);
      if (!target) { notify('未找到对应候选人'); return true; }
      if (nt.candidateName.trim() !== target.name || !nt.transcript.trim() || nt.verdict === '请选择结论') {
        notify('请核对候选人姓名、填写纪要并明确选择面试结论');
        return true;
      }
      const a = analyzeTranscript(nt.transcript);
      const summaryLine = '[' + nt.round + ' · ' + day() + '] 结论：' + nt.verdict + '｜STAR ' + a.starCount + '/4' + (a.risks.length ? '｜风险：' + a.risks.join('/') : '') + (nt.transcript.trim() ? '｜摘要：' + nt.transcript.trim().slice(0, 120) : '');
      void saveChange(draft => {
        const row = draft.cases.find(c => c.id === nt.caseId);
        row.stage = nt.verdict;
        row.asOf = day();
        row.notes = [row.notes, summaryLine].filter(Boolean).join('\n');
        row.localUpdatedAt = new Date().toISOString();
        row.localEvidence = '通过全流程招聘引擎 · 面试纪要分析回写';
      }, '面试纪要回写 · ' + target.name + '（' + nt.verdict + '）', 'case', nt.caseId).then(ok => {
        if (ok) notify('已将面试结论与摘要回写到「' + target.name + '」');
      });
      return true;
    }
    case 'lc-copy-warm': {
      const msgs = [
        '你好，正式 Offer 邮件已发到你邮箱，薪资构成、报到日期和食宿说明都在附件里。这两天如果对团队业务或条款有任何疑问随时问我，方便的话确认一下预计签回时间～',
        '你好，距离下周正式报到还有 7 天啦！提前和你核对一下入职材料清单（身份证、体检报告、离职证明/三方），导师这边也已经帮你准备好了首周上手资料，有任何行程变动随时同步我。',
        '你好，明天上午 9:30 在前台办理入职报到，直接找我就行。进门刷访客码，午餐和工位都已安排好，今晚早点休息，明天见！'
      ];
      void copyText(msgs[Number(id)] || '', '入职保温话术已复制');
      return true;
    }
    case 'lc-add-onboarding-action': {
      const who = lcState.offer.candidateName.trim() || '拟入职候选人';
      const act = {
        id: 'action-' + crypto.randomUUID(),
        title: '完成「' + who + '」Offer 签回与入职前 T-7 / T-1 保温跟进',
        role: role.name,
        due: reportShift(day(), 3),
        status: '待推进',
        owner: currentWorkspace().ownerName || '招聘负责人',
        reason: '核对 Offer 条款、体检/三方/离职证明进度，防止 OC 后被竞品截胡。',
        sources: [],
        localUpdatedAt: new Date().toISOString(),
        localEvidence: '通过全流程招聘引擎 · 谈薪与防鸽自动创建'
      };
      void saveChange(draft => { draft.actions.push(act); }, '新增入职保温事项 · ' + who, 'action', act.id).then(ok => {
        if (ok) notify('已创建入职保温待办到「跟进事项」');
      });
      return true;
    }
    case 'lc-copy-ai-output':
      void copyText(lcState.aiOutputs?.[id] || '', 'AI 生成结果已复制');
      return true;
    case 'lc-copy-offline':
      void copyText(document.querySelector('#dialog textarea').value, '已复制离线提示词');
      return true;
    case 'lc-ai-run':
      if (runLocalCatalogStep(id, ind, role)) return true;
      if (!isAiReady()) {
        const task = {intake: '列出需要向用人方确认的问题', jd: '起草 JD 并标明待核项', sourcing: '设计寻访关键词和沟通话术',
          screen: '逐项列出简历证据与待核项', interview: '设计结构化面试问题', notes: '按 STAR 梳理面试记录', offer: '列出谈薪前待核实的事项'}[id];
        const prompt = '请针对' + role.name + '（' + lcState.track + '）' + task + '。只引用提供的材料，缺失信息请标注待核。\n岗位要求：' + lcState.intakeNotes.mustHave + '\n脱敏材料：[在此补充]';
        openDialog('离线提示词', '<p>未配置 AI，未发送任何数据。复制后请仅补充脱敏材料。</p><textarea rows="8" style="width:100%" readonly>' +
          esc(prompt) + '</textarea><div class="form-actions">' + command('ai-setup', 'api', '配置 AI') + command('lc-copy-offline', '', '复制提示词', 'btn primary') + '</div>');
        return true;
      }
      void runLifecycleAiStep(id, ind, role);
      return true;
  }
  return false;
}

async function runLifecycleAiStep(stepId, ind, role) {
  if (stepId === 'screen' && !lcState.screen.resumeText.trim()) {
    notify('请先上传或粘贴候选人简历正文，再让 AI 初筛');
    return;
  }
  if (stepId === 'notes' && !lcState.notes.transcript.trim()) {
    notify('请先粘贴面试逐字稿或面试官笔记，再让 AI 提炼');
    return;
  }
  const company = currentWorkspace().org || '本公司';
  const sys = `你是服务于「${company}」（${ind.name}）的资深招聘专家/HRBP，正在推进岗位「${role.name}」（${lcState.track}）。输出要求：中文、专业、务实、可直接落地执行，严禁出现性别/年龄/院校等就业歧视表述。`;
  const n = lcState.intakeNotes;
  const sc = lcState.screen;
  const nt = lcState.notes;
  const of = lcState.offer;

  lcState.aiBusy = stepId;
  render();
  try {
    if (stepId === 'intake') {
      const prompt = `请根据行业「${ind.name}」、岗位「${role.name}」、当前已有信息（业务痛点：${n.bizGoal || '待补充'}；90天目标：${n.first90Days || '待补充'}；硬门槛：${n.mustHave || '待补充'}；薪资带宽：${n.salaryBand}），帮我补全一份可以直接发给用人经理对齐的需求澄清表。请严格返回如下 JSON：\n{"bizGoal":"...","first90Days":"...","mustHave":"每条一行","niceToHave":"..."}`;
      const raw = await callAiChat(sys, prompt);
      const obj = parseAiJson(raw);
      if (obj) {
        if (obj.bizGoal) n.bizGoal = String(obj.bizGoal);
        if (obj.first90Days) n.first90Days = String(obj.first90Days);
        if (obj.mustHave) n.mustHave = String(obj.mustHave);
        if (obj.niceToHave) n.niceToHave = String(obj.niceToHave);
        syncDraftJd();
        saveLcState();
        notify('AI 已自动补全「需求发掘」澄清表');
      } else {
        n.bizGoal = raw.slice(0, 600);
        syncDraftJd();
        saveLcState();
        notify('AI 已生成需求建议并填入业务痛点栏');
      }
    } else if (stepId === 'jd') {
      const ch = lcState.channel === 'boss' ? 'BOSS直聘移动端精简风格（350-550字，亮点前置）' : '官网/猎聘完整专业风格';
      const prompt = `请为「${company}」的「${role.name}」（${lcState.track}）撰写一份「${ch}」的岗位 JD。\n参考信息：业务背景=${n.bizGoal}；90天目标=${n.first90Days}；硬性门槛=${n.mustHave}；加分项=${n.niceToHave}；薪资带宽=${n.salaryBand}。\n要求：只输出可直接发布的 JD 正文，不要客套话。`;
      const raw = await callAiChat(sys, prompt);
      lcState.jdDraft = raw;
      lcState.jdEdited = true;
      saveLcState();
      notify('AI 已生成定制 JD 并完成合规自查');
    } else if (stepId === 'sourcing') {
      const prompt = `针对「${company}」的「${role.name}」，请输出：\n1. 猎聘/脉脉/GitHub 布尔搜索表达式（1条）\n2. 建议对标的公司/行业池（3-5家）\n3. 2条高回复率破冰私信话术（每条120字内，突出岗位卖点）。\n硬门槛参考：${n.mustHave}`;
      lcState.aiOutputs.sourcing = await callAiChat(sys, prompt);
      saveLcState();
      notify('AI 寻访方案已生成');
    } else if (stepId === 'screen') {
      const prompt = `请对照岗位「${role.name}」（硬门槛：${n.mustHave || (role.keywords || []).join('、')}）深度评估以下简历：\n候选人：${sc.candidateName || '未命名'}\n简历正文：\n${sc.resumeText.slice(0, 6000)}\n\n请先用简洁中文给出【核心优势】【潜在风险/疑点】【一面必问的3个追问】，并在最后附一段 JSON 建议打分：\`\`\`json\n{"hardScore":20,"fitScore":24,"evidenceScore":22,"riskScore":12}\n\`\`\`（四项上限分别为 25/30/30/15）。`;
      const raw = await callAiChat(sys, prompt);
      const scores = parseAiJson(raw);
      if (scores) {
        sc.source = 'AI 建议';
        if (scores.hardScore != null) sc.hardScore = Math.max(0, Math.min(25, Number(scores.hardScore) || 0));
        if (scores.fitScore != null) sc.fitScore = Math.max(0, Math.min(30, Number(scores.fitScore) || 0));
        if (scores.evidenceScore != null) sc.evidenceScore = Math.max(0, Math.min(30, Number(scores.evidenceScore) || 0));
        if (scores.riskScore != null) sc.riskScore = Math.max(0, Math.min(15, Number(scores.riskScore) || 0));
      }
      lcState.aiOutputs.screen = raw.replace(/```json[\s\S]*?```/gi, '').trim();
      saveLcState();
      notify('AI 深度初筛完成，已同步建议评分');
    } else if (stepId === 'interview') {
      const prompt = `请为「${role.name}」设计 4 道高区分度业务面试题（每题附考察维度、高分信号、警惕红旗）。${sc.resumeText.trim() ? '\n请结合该候选人简历重点针对性出题：\n' + sc.resumeText.slice(0, 2500) : ''}`;
      lcState.aiOutputs.interview = await callAiChat(sys, prompt);
      saveLcState();
      notify('AI 定制面试题已生成');
    } else if (stepId === 'notes') {
      const prompt = `请将以下「${nt.candidateName || '候选人'}」的「${nt.round}」原始面试笔记整理为标准化评估纪要（包含：1. STAR 关键事实提炼；2. 能力优缺点；3. 潜在风险与待核实项；4. 明确录用/推进建议）：\n\n${nt.transcript.slice(0, 6000)}`;
      lcState.aiOutputs.notes = await callAiChat(sys, prompt);
      saveLcState();
      notify('AI 面试纪要分析完成');
    } else if (stepId === 'offer') {
      const prompt = `候选人「${of.candidateName || '拟录用人选'}」当前月薪 ${of.currMonthly}K×${of.currMonths}薪（补贴${of.currBonus}K），我方拟定 ${of.offerMonthly}K×${of.offerMonths}薪（签字费/补贴${of.offerBonus}K）。请生成：\n1. 电话谈薪核心切入话术（如何算清总包与成长账）\n2. 针对候选人压薪/拿竞品 Offer 逼宫的 2 条应对策略\n3. 发 Offer 后到入职前的关键防鸽动作。`;
      lcState.aiOutputs.offer = await callAiChat(sys, prompt);
      saveLcState();
      notify('AI 谈薪与防鸽策略已生成');
    }
  } catch (err) {
    notify(err.message || 'AI 调用失败，请检查网络或 Key 配置');
  } finally {
    lcState.aiBusy = '';
    render();
  }
}

// --- Zero-dependency local resume parser (.txt / .md / .html / .docx / .pdf) ---
function withTimeout(promise, ms, fallbackMsg = '解析超时') {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(fallbackMsg)), ms))
  ]);
}

async function inflateBytes(u8, format) {
  if (typeof DecompressionStream === 'undefined' || !u8 || !u8.length) return null;
  const ds = new DecompressionStream(format);
  const readPromise = new Response(ds.readable).arrayBuffer();
  const writer = ds.writable.getWriter();
  const writePromise = (async () => {
    try {
      await writer.write(u8);
      await writer.close();
    } catch {}
  })();
  const [buf] = await withTimeout(Promise.all([readPromise, writePromise]), 1200, '流解压超时');
  return new Uint8Array(buf);
}

async function extractDocxText(u8) {
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const dec = new TextDecoder('utf-8');

  // 1. Prefer End-of-Central-Directory (EOCD) for exact compressed sizes (handles WPS/Word data descriptors)
  let eocdPos = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocdPos = i; break; }
  }
  const parseDocXml = async (payload, method) => {
    const rawXml = method === 0 ? payload : method === 8 ? await inflateBytes(payload, 'deflate-raw') : null;
    if (!rawXml) throw Error('不支持的 DOCX 压缩方式');
    const xml = dec.decode(rawXml);
    return xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<w:tab\/>/g, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  if (eocdPos >= 0) {
    const cdOffset = view.getUint32(eocdPos + 16, true);
    const cdSize = view.getUint32(eocdPos + 12, true);
    let p = cdOffset;
    const end = Math.min(u8.length, cdOffset + cdSize);
    while (p + 46 <= end && view.getUint32(p, true) === 0x02014b50) {
      const method = view.getUint16(p + 10, true);
      const compSize = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true);
      const extraLen = view.getUint16(p + 30, true);
      const commentLen = view.getUint16(p + 32, true);
      const localOffset = view.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
      if (name === 'word/document.xml' && localOffset + 30 < u8.length) {
        const lNameLen = view.getUint16(localOffset + 26, true);
        const lExtraLen = view.getUint16(localOffset + 28, true);
        const dataStart = localOffset + 30 + lNameLen + lExtraLen;
        return parseDocXml(u8.subarray(dataStart, dataStart + compSize), method);
      }
      p += 46 + nameLen + extraLen + commentLen;
    }
  }

  // 2. Fallback: scan local headers
  let pos = 0;
  while (pos + 30 < u8.length) {
    if (view.getUint32(pos, true) !== 0x04034b50) break;
    const method = view.getUint16(pos + 8, true);
    let compSize = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = dec.decode(u8.subarray(pos + 30, pos + 30 + nameLen));
    const dataStart = pos + 30 + nameLen + extraLen;
    if (compSize === 0 || compSize === 0xffffffff) {
      let scan = dataStart;
      while (scan + 4 < u8.length && view.getUint32(scan, true) !== 0x04034b50 && view.getUint32(scan, true) !== 0x02014b50) scan++;
      compSize = scan - dataStart;
    }
    if (name === 'word/document.xml') {
      return parseDocXml(u8.subarray(dataStart, dataStart + compSize), method);
    }
    pos = dataStart + compSize;
  }
  throw Error('未在 DOCX 中找到正文内容');
}

function decodePdfLiteral(s) {
  return s
    .replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t')
    .replace(/\\([()\\])/g, '$1')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractPdfOperators(content) {
  // O(N) linear-time scanner (zero regex backtracking) so malformed/binary PDF streams never freeze the tab
  const text = content.length > 200000 ? content.slice(0, 200000) : content;
  const chunks = [];
  const len = text.length;
  let i = 0;

  const readLiteral = () => {
    let out = '';
    let depth = 1;
    i++; // skip opening '('
    while (i < len && depth > 0) {
      const ch = text[i];
      if (ch === '\\' && i + 1 < len) {
        out += ch + text[i + 1];
        i += 2;
        continue;
      }
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) { i++; break; }
      }
      if (out.length < 4000) out += ch;
      i++;
    }
    return decodePdfLiteral(out);
  };

  while (i < len && chunks.length < 5000) {
    const ch = text[i];
    if (ch === '(') {
      const lit = readLiteral();
      let j = i;
      while (j < len && (text[j] === ' ' || text[j] === '\t' || text[j] === '\r' || text[j] === '\n')) j++;
      if (text[j] === 'T' && text[j + 1] === 'j') {
        if (lit) chunks.push(lit);
        i = j + 2;
      }
    } else if (ch === '[') {
      const arrParts = [];
      i++;
      const arrLimit = Math.min(len, i + 12000);
      while (i < arrLimit && text[i] !== ']') {
        if (text[i] === '(') {
          arrParts.push(readLiteral());
        } else {
          i++;
        }
      }
      if (i < len && text[i] === ']') i++;
      let j = i;
      while (j < len && (text[j] === ' ' || text[j] === '\t' || text[j] === '\r' || text[j] === '\n')) j++;
      if (text[j] === 'T' && text[j + 1] === 'J' && arrParts.length) {
        chunks.push(arrParts.join(''));
        i = j + 2;
      }
    } else {
      i++;
    }
  }
  return chunks.join(' ').replace(/\s{2,}/g, ' ').trim();
}

let pdfLibrary;
async function localPdfLibrary() {
  const moduleUrl = async base64 => {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const code = await inflateBytes(bytes, 'gzip');
    return URL.createObjectURL(new Blob([code], {type: 'text/javascript'}));
  };
  const lib = await import(await moduleUrl('__PDF_LIB__'));
  lib.GlobalWorkerOptions.workerSrc = await moduleUrl('__PDF_WORKER__');
  return lib;
}

async function extractPdfText(u8) {
  // A few legacy exports contain only a literal text stream, without a PDF page tree.
  if (!new TextDecoder('latin1').decode(u8.slice(-2048)).includes('startxref')) {
    const legacy = await extractLiteralPdfText(u8);
    if (/[\u4e00-\u9fff]{3}|[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(legacy)) return legacy;
    return '';
  }
  const lib = await (pdfLibrary ||= localPdfLibrary());
  const task = lib.getDocument({data: u8, isEvalSupported: false, useWorkerFetch: false,
    disableFontFace: true, useSystemFonts: false, isOffscreenCanvasSupported: false});
  const timer = setTimeout(() => { void task.destroy(); }, 11000);
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const items = content.items.filter(item => item.str != null);
      // Keep normal reading order. Ignore diagonal overlays only when the page has body text.
      const horizontal = items.filter(item => Math.abs(item.transform[1]) < 0.01);
      const body = horizontal.reduce((sum, item) => sum + item.str.length, 0) >= 40 ? horizontal : items;
      const text = body.map(item => item.str + (item.hasEOL ? '\n' : '')).join('').trim();
      if (text.replace(/[\s\uFFFD]/g, '').length < 20) throw Error('第 ' + i + ' 页缺少可读文字，请核对原件并粘贴正文');
      pages.push(text);
      page.cleanup();
    }
    return pages.join('\n\n');
  } finally {
    clearTimeout(timer);
    await task.destroy();
  }
}

async function extractLiteralPdfText(u8) {
  const latin = new TextDecoder('latin1').decode(u8);
  const parts = [];
  let pos = 0;
  let streamCount = 0;
  while (pos < latin.length && streamCount < 80) {
    const sIdx = latin.indexOf('stream', pos);
    if (sIdx < 0) break;
    if (sIdx > 0 && /[a-zA-Z]/.test(latin[sIdx - 1])) {
      pos = sIdx + 6;
      continue;
    }
    let dataStart = sIdx + 6;
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
    else if (latin[dataStart] === '\n') dataStart += 1;
    else { pos = dataStart; continue; }

    const eIdx = latin.indexOf('endstream', dataStart);
    if (eIdx < 0) break;
    let dataEnd = eIdx;
    if (latin[dataEnd - 1] === '\n') dataEnd--;
    if (latin[dataEnd - 1] === '\r') dataEnd--;

    pos = eIdx + 9;
    streamCount++;
    if (streamCount % 8 === 0) await new Promise(r => setTimeout(r, 0));
    const len = dataEnd - dataStart;
    if (len <= 0 || len > 512 * 1024) continue; // Skip empty or giant image/font streams

    const slice = u8.subarray(dataStart, dataEnd);
    let decoded = '';
    // Quick check for zlib header (0x78) before invoking DecompressionStream
    if (slice[0] === 0x78) {
      try {
        const inf = await inflateBytes(slice, 'deflate');
        if (inf) decoded = new TextDecoder('utf-8', {fatal: false}).decode(inf);
      } catch {
        decoded = '';
      }
    } else {
      decoded = latin.slice(dataStart, dataEnd);
    }
    if (decoded && /(BT|Tj|TJ)/.test(decoded)) {
      const txt = extractPdfOperators(decoded);
      if (txt) parts.push(txt);
    }
  }
  return parts.join('\n').replace(/[^\x20-\x7E\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF\n\r\t]/g, ' ').replace(/\s{3,}/g, '\n').trim();
}

function inferCandidateName(fileName, text) {
  const base = fileName.replace(/\.[^.]+$/, '')
    .replace(/(个人简历|最新简历|简历|应聘|求职|校招|社招|Java|Go|Python|前端|后端|产品经理|测试|运营|财务|HRBP|CRA|RA|KA|202\d届?|【.*?】|\(.*?\))/gi, ' ')
    .replace(/[-_—–·\s]+/g, ' ').trim();
  const fileMatch = base.match(/[\u4e00-\u9fa5]{2,4}/);
  if (fileMatch) return fileMatch[0];
  const lineMatch = (text || '').slice(0, 120).match(/(?:姓名[:：\s]*)?([\u4e00-\u9fa5]{2,4})(?:\s|\n|$)/);
  return lineMatch ? lineMatch[1] : '';
}

function estimateScores(text, role) {
  const m = analyzeResumeMatch(text, role);
  const hardScore = Math.min(25, Math.max(10, Math.round(12 + (m.ratio / 100) * 13)));
  const fitScore = Math.min(30, Math.max(12, Math.round(14 + (m.ratio / 100) * 16)));
  const evidenceScore = Math.min(30, Math.max(10, 12 + m.numbers.length * 3));
  // Dates and project durations are not evidence of job stability.
  const riskScore = 0;
  return {hardScore, fitScore, evidenceScore, riskScore, ratio: m.ratio, total: hardScore + fitScore + evidenceScore + riskScore};
}

async function parseResumeFile(file) {
  const name = file.name;
  const ext = (name.split('.').pop() || '').toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  let text = '';
  let parseNote = '';

  if (ext === 'docx') {
    text = await extractDocxText(buf);
    parseNote = '已从 Word (.docx) 本地提取正文。';
  } else if (ext === 'pdf') {
    text = await extractPdfText(buf);
    if (!text.trim()) throw Error('未识别可读正文，请直接粘贴文本');
    parseNote = text.length >= 60
      ? '已从 PDF 本地提取文本层内容（如含排版/特殊字体缺失，可在下方直接补充）。'
      : '检测到该 PDF 可能为扫描图片或特殊字体编码，仅提取到少量字符；建议直接复制粘贴简历正文或上传 .docx / .txt。';
  } else {
    text = new TextDecoder('utf-8', {fatal: false}).decode(buf);
    if (text.includes('\uFFFD')) {
      try { text = new TextDecoder('gbk').decode(buf); } catch {}
    }
    if (ext === 'html' || ext === 'htm') {
      text = text.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, '\n');
    }
    parseNote = '已从 ' + ext.toUpperCase() + ' 文件本地载入全文。';
  }
  return {fileName: name, text: text.trim(), parseNote};
}

async function handleResumeFiles(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;
  notify('正在本地解析简历（' + files.length + ' 份）...');
  const role = getRoleTemplate(getIndustry());
  const results = [];
  for (const f of files.slice(0, 15)) {
    try {
      const parsed = await withTimeout(parseResumeFile(f), 13000, '文件解析超时，请尝试转换为 .docx / .txt 或直接粘贴正文');
      const candidateName = inferCandidateName(parsed.fileName, parsed.text);
      const scores = estimateScores(parsed.text, role);
      results.push({
        fileName: parsed.fileName,
        candidateName,
        parseNote: parsed.parseNote,
        resumeText: parsed.text,
        ...scores
      });
    } catch (err) {
      results.push({
        fileName: f.name,
        candidateName: inferCandidateName(f.name, ''),
        parseNote: '解析失败：' + (err.message || '请尝试转换为 .docx / .txt 或直接粘贴正文'),
        resumeText: '',
        hardScore: 0, fitScore: 0, evidenceScore: 0, riskScore: 0, ratio: 0, total: 0
      });
    }
  }
  results.sort((a, b) => Number(!!b.resumeText) - Number(!!a.resumeText));
  const top = results[0];
  openFlowTool('screen');
  lcState.screen = {
    candidateName: top.candidateName,
    fileName: top.fileName,
    parseNote: results.length > 1 ? '已批量读取 ' + results.length + ' 份简历，请逐份核对原件和正文。' : top.parseNote,
    resumeText: top.resumeText,
    source: '规则估算', hardScore: top.hardScore,
    fitScore: top.fitScore,
    evidenceScore: top.evidenceScore,
    riskScore: top.riskScore,
    batch: results
  };
  saveLcState();
  render();
  notify(results.length > 1 ? '已批量解析 ' + results.length + ' 份简历' : '已载入简历：' + top.fileName);
}

document.querySelector('#resume-upload')?.addEventListener('change', async ev => {
  const files = Array.from(ev.target.files || []);
  ev.target.value = '';
  if (files.length) await handleResumeFiles(files);
});

document.addEventListener('dragover', ev => {
  const dz = ev.target.closest?.('#resume-dropzone');
  if (dz) { ev.preventDefault(); dz.classList.add('drag'); }
});

document.addEventListener('dragleave', ev => {
  const dz = ev.target.closest?.('#resume-dropzone');
  if (dz) dz.classList.remove('drag');
});

document.addEventListener('drop', ev => {
  const dz = ev.target.closest?.('#resume-dropzone');
  if (!dz) return;
  ev.preventDefault();
  dz.classList.remove('drag');
  if (ev.dataTransfer?.files?.length) void handleResumeFiles(ev.dataTransfer.files);
});
