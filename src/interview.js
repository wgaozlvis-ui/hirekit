const interviewKinds = {
  self: '我的面试复盘',
  interviewer: '面试官分析',
  colleague: '同事历史案例'
};
let interviewTab = 'all';
let interviewQuery = '';

function interviewLabel(kind) { return interviewKinds[kind] || '面试分析'; }

function normalizeInterviewRole(value) {
  return String(value || '').toLocaleLowerCase().replace(/[\s/\\|,，。；;:：·\-—_()[\]{}（）【】「」《》]/g, '');
}

function interviewRoleTokens(value) {
  return [...new Set((String(value || '').toLocaleLowerCase().match(/[a-z0-9]+|[\u4e00-\u9fff]{2,}/g) || [])
    .filter(token => token.length > 1 && !['工程师', '专员', '经理', '岗位'].includes(token)))];
}

function findInterviewRoleTemplate(roleName) {
  const target = normalizeInterviewRole(roleName);
  if (!target) return null;
  const roles = [...(seed.presets?.industries || [])].flatMap(ind => getRoleTemplatesForIndustry(ind));
  const direct = roles.find(role => {
    const name = normalizeInterviewRole(role.name);
    return name === target || name.includes(target) || target.includes(name);
  });
  if (direct) return direct;
  const targetTokens = interviewRoleTokens(roleName);
  if (!targetTokens.length) return null;
  const ranked = roles.map(role => {
    const roleTokens = interviewRoleTokens(role.name);
    const matched = roleTokens.filter(token => target.includes(token));
    const score = matched.reduce((sum, token) => sum + token.length, 0) / Math.max(roleTokens.reduce((sum, token) => sum + token.length, 0), 1);
    return {role, score, matched};
  }).sort((a, b) => b.score - a.score);
  return ranked[0]?.score >= 0.35 ? ranked[0].role : null;
}

function redactInterviewText(value) {
  return String(value || '')
    .replace(/\b1[3-9]\d{9}\b/g, '[手机号]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[邮箱]')
    .replace(/\b\d{17}[0-9Xx]\b/g, '[证件号]');
}

function interviewAiPrompt(row, analysis) {
  const subject = row.kind === 'colleague' ? '已脱敏同事案例' : (row.subject || '面试对象');
  const resume = row.resumeText ? '\n已脱敏简历正文：\n' + redactInterviewText(row.resumeText) : '';
  return '请作为招聘复盘助手，只基于提供的材料分析，不要补写未出现的事实。输出结构化结论，明确区分“已有证据”“待核实”和“建议动作”。\n' +
    '分析类型：' + interviewLabel(row.kind) + '\n对象：' + subject + '\n岗位：' + (row.role || '待补充') + '\n' +
    '本地规则摘要：' + analysis.strengths + '\n本地待核：' + (analysis.risks.join('；') || '暂无') + resume +
    '\n面试逐字稿或笔记：\n' + redactInterviewText(row.transcript) +
    '\n请按以下结构回答：1. 证据摘要 2. 优势 3. 风险与待核问题 4. 面试官/候选人可改进点 5. 下一步动作。';
}

function interviewAiBlocked(row) {
  return row.kind === 'colleague' && !['已脱敏', '已获授权'].includes(row.privacy);
}

function interviewReviewAnalysis(row) {
  const transcript = String(row.transcript || '');
  const resume = String(row.resumeText || '');
  const star = typeof analyzeTranscript === 'function' ? analyzeTranscript(transcript) : {starCount: 0, quant: [], risks: []};
  const questionLines = transcript.split(/\n|(?<=[？?])/).map(s => s.trim()).filter(Boolean);
  const questions = questionLines.filter(s => /[？?]|请.*(?:讲|说明|举例|如何|为什么|怎么)|你.*(?:做|负责|处理)/.test(s));
  const openQuestions = questions.filter(s => /请讲|举例|如何|为什么|经历|说明|具体|复盘|你做了什么|怎么验证/.test(s));
  const followUps = questions.filter(s => /具体|为什么|结果|数据|个人负责|怎么验证|追问|如果重来/.test(s));
  const evidencePrompts = questions.filter(s => /结果|数据|指标|上线|验证|职责|个人|证据|量化/.test(s));
  let match = null;
  if (row.kind === 'colleague' && resume && typeof analyzeResumeMatch === 'function') {
    const role = findInterviewRoleTemplate(row.role);
    if (role) match = analyzeResumeMatch(resume, role);
  }
  if (row.kind === 'interviewer') {
    const quality = questions.length ? Math.round((openQuestions.length * 25 + followUps.length * 20 + evidencePrompts.length * 20) / questions.length) : 0;
    return {star, questions, openQuestions, followUps, evidencePrompts, match, score: Math.min(100, quality),
      strengths: [openQuestions.length ? '开放式问题占比 ' + Math.round(openQuestions.length / Math.max(questions.length, 1) * 100) + '%' : '尚未识别开放式问题', followUps.length ? '有 ' + followUps.length + ' 个证据追问' : '缺少连续追问'].join('；'),
      risks: [questions.length < 3 ? '面试问题数量偏少，难以形成可比较证据' : '', evidencePrompts.length < 2 ? '对结果、数据或个人职责的追问不足' : '', !transcript ? '缺少面试原文，不能评价实际提问' : ''].filter(Boolean)};
  }
  if (row.kind === 'colleague') {
    return {star, questions, openQuestions, followUps, evidencePrompts, match, score: match?.ratio || 0,
      strengths: [match ? '岗位关键词覆盖 ' + match.ratio + '%' : '尚未匹配岗位库', star.starCount ? '面试记录 STAR ' + star.starCount + '/4' : '尚未形成 STAR 证据'].join('；'),
      risks: [...(match?.mentions || []).map(k => '仅简历提及，需核实：' + k), ...(star.risks || [])]};
  }
  const firstPerson = (transcript.match(/我(?:负责|设计|实现|推动|解决|验证|主导)/g) || []).length;
  return {star, questions, openQuestions, followUps, evidencePrompts, match, score: star.starCount * 25,
    strengths: [star.starCount >= 3 ? 'STAR 证据较完整' : '需要补齐 STAR 结构', firstPerson ? '识别到 ' + firstPerson + ' 处个人行动表述' : '个人行动表述不足', star.quant?.length ? '包含量化结果' : '缺少量化结果'].join('；'),
    risks: [...(star.risks || []), ...(star.starCount < 3 ? ['回答缺少完整情境、行动或结果'] : [])]};
}

function interviewReviewCard(row) {
  const a = interviewReviewAnalysis(row);
  const meta = [row.role, row.track, row.date || '日期待补'].filter(Boolean).join(' · ');
  return '<article class="panel interview-card"><div class="split-line"><div><span class="meta">' + esc(interviewLabel(row.kind)) + '</span><h3>' + esc(row.subject || '未命名分析') + '</h3></div>' + chip((row.privacy || '待核实') + ' · ' + (a.score ? a.score + ' 分参考' : '待分析'), a.score >= 70 ? 'green' : 'gold') + '</div>' +
    '<p class="meta">' + esc(meta) + (row.relatedPerson ? ' · 相关人：' + esc(row.relatedPerson) : '') + '</p>' +
    (row.resumeFileName ? '<p class="meta">📄 已上传简历：' + esc(row.resumeFileName) + '</p>' : '') +
    '<p class="compact">' + esc(a.strengths) + '</p>' +
    (a.risks.length ? '<p class="note">待核：' + esc(a.risks.join('；')) + '</p>' : '') +
    '<div class="form-actions">' + command('interview-analyze', row.id, '查看分析', 'btn primary') + command('interview-edit', row.id, '编辑', 'btn') + command('interview-delete', row.id, '删除', 'btn danger') + '</div></article>';
}

function interviewView() {
  const all = Array.isArray(ds.interviewReviews) ? ds.interviewReviews : [];
  const records = all.filter(row => (interviewTab === 'all' || row.kind === interviewTab) &&
    searchable(interviewQuery, row.subject, row.role, row.track, row.relatedPerson, row.notes, row.transcript));
  const counts = Object.entries(interviewKinds).map(([key, label]) => '<button class="stat-card" data-cmd="interview-tab" data-id="' + key + '"><strong>' + all.filter(r => r.kind === key).length + '</strong><span>' + label + '</span></button>').join('');
  const tabsHtml = '<div class="tabs interview-tabs"><button class="tab ' + (interviewTab === 'all' ? 'selected' : '') + '" data-cmd="interview-tab" data-id="all">全部</button>' + Object.entries(interviewKinds).map(([key, label]) => '<button class="tab ' + (interviewTab === key ? 'selected' : '') + '" data-cmd="interview-tab" data-id="' + key + '">' + esc(label) + '</button>').join('') + '</div>';
  return head('面试分析', '单独沉淀自己的面试复盘、面试官提问质量和同事历史招聘案例。默认本地规则分析，不自动调用大模型。', command('interview-new', 'self', '＋ 我的面试', 'btn') + command('interview-new', 'interviewer', '＋ 面试官分析', 'btn') + command('interview-new', 'colleague', '＋ 同事案例', 'btn primary')) +
    '<section class="interview-summary">' + counts + '</section>' +
    '<section class="panel"><div class="toolbar">' + tabsHtml + '<input class="search" id="interview-search" placeholder="搜索对象、岗位、同事或面试内容" value="' + esc(interviewQuery) + '"></div>' +
    '<p class="meta">分析结果只用于复盘与校准。涉及同事的简历或面试材料，请先脱敏并确认授权。</p>' +
    '<div class="cards interview-grid">' + (records.length ? records.map(interviewReviewCard).join('') : '<p class="empty">当前没有面试分析记录。可以先新建一条脱敏样例。</p>') + '</div></section>';
}

function interviewFormValue(row, key, fallback = '') { return esc(row?.[key] ?? fallback); }

function openInterviewReviewDialog(kind = 'self', row = null) {
  const current = row || {kind, subject: kind === 'self' ? currentWorkspace().ownerName || '' : '', role: getRoleTemplate?.()?.name || '', track: lcState?.track || '社招', date: day(), relatedPerson: '', privacy: '待核实', resumeText: '', resumeFileName: '', resumeParseNote: '', transcript: '', notes: '', aiAnalysis: ''};
  const title = row ? '编辑面试分析' : '新建' + interviewLabel(kind);
  openDialog(title, '<p class="muted compact">默认使用本地规则识别 STAR、量化证据、开放式问题和风险点。只有你主动点击「运行 AI 深度分析」时，材料才会按当前 AI 配置发送。</p>' +
    '<form id="interview-review-form" class="blockgap" data-id="' + esc(row?.id || '') + '"><div class="form-grid">' +
    '<label class="field"><span>分析类型</span><select name="kind">' + Object.entries(interviewKinds).map(([key, label]) => '<option value="' + key + '"' + (current.kind === key ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>' +
    '<label class="field"><span>分析对象 *</span><input name="subject" required maxlength="60" value="' + interviewFormValue(current, 'subject') + '" placeholder="候选人、面试官或同事姓名/代号"></label>' +
    '<label class="field"><span>岗位</span><input name="role" maxlength="80" value="' + interviewFormValue(current, 'role') + '" placeholder="例如：Java 开发工程师"></label>' +
    '<label class="field"><span>招聘类型</span><select name="track"><option' + (current.track === '校招' ? ' selected' : '') + '>校招</option><option' + (current.track === '社招' ? ' selected' : '') + '>社招</option><option' + (!['校招','社招'].includes(current.track) ? ' selected' : '') + '>校社招均可</option></select></label>' +
    '<label class="field"><span>面试日期</span><input name="date" type="date" value="' + interviewFormValue(current, 'date', day()) + '"></label>' +
    '<label class="field"><span>相关面试官 / 同事</span><input name="relatedPerson" maxlength="60" value="' + interviewFormValue(current, 'relatedPerson') + '" placeholder="可留空"></label>' +
    '<label class="field"><span>材料状态</span><select name="privacy"><option' + (current.privacy === '已脱敏' ? ' selected' : '') + '>已脱敏</option><option' + (current.privacy === '已获授权' ? ' selected' : '') + '>已获授权</option><option' + (current.privacy !== '已脱敏' && current.privacy !== '已获授权' ? ' selected' : '') + '>待核实</option></select></label>' +
    '<label class="field wide"><span>简历 PDF（同事案例推荐上传）</span><div class="interview-resume-picker" id="interview-resume-picker"><button type="button" class="btn primary" data-cmd="interview-resume-pick">📄 上传 PDF 简历</button><span id="interview-resume-file" class="meta">' + esc(current.resumeFileName || '尚未上传 PDF') + '</span></div><p id="interview-resume-status" class="form-note">' + esc(current.resumeParseNote || '文件只在当前浏览器本地解析，不会自动上传。扫描件或特殊字体 PDF 需要人工核对。') + '</p><textarea name="resumeText" rows="6" placeholder="上传 PDF 后这里显示解析正文。扫描件无法识别时，可在此补充已脱敏正文">' + interviewFormValue(current, 'resumeText') + '</textarea></label>' +
    '<label class="field wide"><span>面试逐字稿 / 面试笔记 *</span><textarea name="transcript" rows="8" required placeholder="可按 S/T/A/R 或问答顺序粘贴">' + interviewFormValue(current, 'transcript') + '</textarea></label>' +
    '<label class="field wide"><span>人工补充结论</span><textarea name="notes" rows="3" placeholder="保留人工判断、未决事项和下一步">' + interviewFormValue(current, 'notes') + '</textarea></label>' +
    '</div><div class="form-actions"><button type="button" class="btn" data-cmd="close">取消</button><button type="submit" class="btn primary">保存并本地分析</button></div></form>');
  const form = document.querySelector('#interview-review-form');
  if (form) {
    form.dataset.resumeFileName = current.resumeFileName || '';
    form.dataset.resumeParseNote = current.resumeParseNote || '';
  }
  const resumeInput = document.querySelector('#interview-resume-upload');
  if (resumeInput) resumeInput.onchange = async ev => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file || !form) return;
    const status = document.querySelector('#interview-resume-status');
    const nameEl = document.querySelector('#interview-resume-file');
    if (!/\.pdf$/i.test(file.name)) {
      if (status) status.textContent = '只接受 PDF 简历。';
      return;
    }
    if (status) status.textContent = '正在本地解析 PDF，请稍候…';
    try {
      const parsed = await (typeof withTimeout === 'function'
        ? withTimeout(parseResumeFile(file), 13000, 'PDF 解析超时，请检查文件或补充正文')
        : parseResumeFile(file));
      form.elements.resumeText.value = parsed.text || '';
      form.dataset.resumeFileName = parsed.fileName;
      form.dataset.resumeParseNote = parsed.parseNote || '已从 PDF 本地提取正文。';
      if (!form.elements.subject.value.trim() && typeof inferCandidateName === 'function') {
        form.elements.subject.value = inferCandidateName(parsed.fileName, parsed.text);
      }
      if (nameEl) nameEl.textContent = parsed.fileName;
      if (status) status.textContent = form.dataset.resumeParseNote;
      notify('已在本机解析简历：' + parsed.fileName);
    } catch (err) {
      form.dataset.resumeFileName = file.name;
      form.dataset.resumeParseNote = '解析失败：' + (err.message || '请补充已脱敏正文');
      if (nameEl) nameEl.textContent = file.name;
      if (status) status.textContent = form.dataset.resumeParseNote;
      notify('PDF 解析失败，请补充已脱敏正文');
    }
  };
  form?.addEventListener('submit', async ev => {
    ev.preventDefault();
    const fd = new FormData(form);
    const id = form.dataset.id || 'interview-' + crypto.randomUUID();
    const next = {id, kind: String(fd.get('kind') || 'self'), subject: String(fd.get('subject') || '').trim(), role: String(fd.get('role') || '').trim(), track: String(fd.get('track') || ''), date: String(fd.get('date') || ''), relatedPerson: String(fd.get('relatedPerson') || '').trim(), privacy: String(fd.get('privacy') || '待核实'), resumeText: String(fd.get('resumeText') || '').trim(), resumeFileName: String(form.dataset.resumeFileName || ''), resumeParseNote: String(form.dataset.resumeParseNote || ''), transcript: String(fd.get('transcript') || '').trim(), notes: String(fd.get('notes') || '').trim(), aiAnalysis: row?.aiAnalysis || '', aiAnalyzedAt: row?.aiAnalyzedAt || '', localUpdatedAt: new Date().toISOString(), localEvidence: '面试分析板块本地规则分析'};
    if (!next.subject || !next.transcript) { notify('请填写分析对象和面试原文'); return; }
    const old = row;
    await saveChange(draft => {
      draft.interviewReviews ||= [];
      const index = draft.interviewReviews.findIndex(item => item.id === id);
      if (index >= 0) draft.interviewReviews[index] = next;
      else draft.interviewReviews.unshift(next);
    }, () => (old ? '更新' : '新增') + interviewLabel(next.kind) + ' · ' + next.subject, 'interview', id);
  });
}

function openInterviewAnalysis(id) {
  const row = (ds.interviewReviews || []).find(item => item.id === id);
  if (!row) return;
  const a = interviewReviewAnalysis(row);
  const match = a.match ? '<h3>简历与岗位库</h3><p>命中 ' + a.match.matched.length + '/' + a.match.kws.length + '，规则覆盖 ' + a.match.ratio + '%。</p><div class="kw-tags">' + a.match.matched.map(k => chip('✓ ' + k, 'green')).join('') + a.match.missing.map(k => chip('未见 ' + k)).join('') + '</div>' : '';
  const interviewer = row.kind === 'interviewer' ? '<h3>面试官提问结构</h3><p>问题 ' + a.questions.length + ' 个，开放式 ' + a.openQuestions.length + ' 个，追问 ' + a.followUps.length + ' 个，证据追问 ' + a.evidencePrompts.length + ' 个。</p>' : '';
  const aiOutput = row.aiAnalysis ? '<section class="ai-analysis-output"><h3>AI 深度分析（已保存在本机）</h3><pre>' + esc(row.aiAnalysis) + '</pre><p class="meta">分析时间：' + esc(row.aiAnalyzedAt || '—') + '</p></section>' : '';
  const aiButton = isAiReady() && !interviewAiBlocked(row)
    ? command('interview-ai', row.id, row.aiAnalysis ? '重新运行 AI 深度分析' : '运行 AI 深度分析', 'btn primary')
    : command('ai-setup', 'api', '配置 AI 后分析', 'btn primary');
  openDialog(interviewLabel(row.kind) + ' · ' + row.subject, '<p class="meta">' + esc([row.role, row.track, row.date].filter(Boolean).join(' · ')) + ' · 材料状态：' + esc(row.privacy || '待核实') + '</p>' +
    '<section class="panel"><h3>本地分析结果</h3><p>' + esc(a.strengths) + '</p>' + (a.risks.length ? '<p class="note">待核：' + esc(a.risks.join('；')) + '</p>' : '') + match + interviewer +
    aiOutput + '<h3>人工补充</h3><p>' + esc(row.notes || '暂无') + '</p><details><summary>查看面试原文</summary><pre style="white-space:pre-wrap;line-height:1.7">' + esc(row.transcript) + '</pre></details>' + (row.resumeText ? '<details><summary>查看已上传简历正文</summary><pre style="white-space:pre-wrap;line-height:1.7">' + esc(row.resumeText) + '</pre></details>' : '') + '</section>' +
    '<div class="form-actions">' + aiButton + command('interview-prompt', row.id, '复制脱敏 AI Prompt', 'btn') + command('interview-edit', row.id, '编辑', 'btn') + '</div>');
}

async function runInterviewAiAnalysis(id) {
  const row = (ds.interviewReviews || []).find(item => item.id === id);
  if (!row) return;
  if (interviewAiBlocked(row)) {
    openDialog('AI 分析前需要确认材料状态', '<p>同事历史案例含有简历或面试材料时，请先确认已脱敏或已获授权，再发送给 AI 服务。</p><div class="form-actions">' + command('interview-edit', row.id, '编辑材料状态', 'btn primary') + command('interview-prompt', row.id, '复制脱敏 Prompt', 'btn') + '</div>');
    return;
  }
  if (!isAiReady()) {
    openDialog('尚未连接 AI', '<p>工作台当前仍使用本地规则。配置 AI 后可以在本机发起深度分析，也可以复制脱敏 Prompt 到网页 AI。</p><div class="form-actions">' + command('ai-setup', 'api', '配置 AI 助手', 'btn primary') + command('interview-prompt', row.id, '复制脱敏 Prompt', 'btn') + '</div>');
    return;
  }
  const analysis = interviewReviewAnalysis(row);
  openDialog('AI 正在分析 · ' + row.subject, '<p class="muted compact">材料将按当前 AI 配置发送。分析结果只保存到本机工作台。</p><p>正在分析 STAR、证据、风险和下一步动作…</p>');
  try {
    const content = await callAiChat('你是 HireKit 招聘复盘助手。只基于材料回答，禁止编造候选人经历或面试事实。', interviewAiPrompt(row, analysis), {temperature: 0.2, timeoutMs: 60000});
    const saved = await saveChange(draft => {
      const target = (draft.interviewReviews || []).find(item => item.id === id);
      if (!target) return false;
      target.aiAnalysis = content;
      target.aiAnalyzedAt = new Date().toISOString();
      target.localEvidence = '本地规则 + 已配置 AI 深度分析';
    }, 'AI 深度分析 · ' + row.subject, 'interview', id);
    if (saved) openInterviewAnalysis(id);
  } catch (err) {
    openDialog('AI 分析失败', '<p class="note">' + esc(err.message || '请稍后重试') + '</p><p class="muted compact">原文没有自动上传到其他服务。你可以检查 AI 配置，或复制脱敏 Prompt 到网页 AI。</p><div class="form-actions">' + command('ai-setup', 'api', '检查 AI 配置', 'btn primary') + command('interview-prompt', row.id, '复制脱敏 Prompt', 'btn') + '</div>');
  }
}

function interviewEvent(cmd, id) {
  if (!cmd.startsWith('interview-')) return false;
  if (cmd === 'interview-tab') { interviewTab = id || 'all'; render(); return true; }
  if (cmd === 'interview-new') { openInterviewReviewDialog(id || 'self'); return true; }
  if (cmd === 'interview-resume-pick') { document.querySelector('#interview-resume-upload')?.click(); return true; }
  const row = (ds.interviewReviews || []).find(item => item.id === id);
  if (!row) { notify('未找到这条面试分析记录'); return true; }
  if (cmd === 'interview-analyze') openInterviewAnalysis(id);
  else if (cmd === 'interview-ai') void runInterviewAiAnalysis(id);
  else if (cmd === 'interview-edit') openInterviewReviewDialog(row.kind, row);
  else if (cmd === 'interview-delete') openDialog('确认删除面试分析', '<p>确定删除「' + esc(row.subject) + '」的本地分析吗？</p><div class="form-actions">' + command('close', '', '取消') + command('interview-delete-confirm', id, '确认删除', 'btn danger') + '</div>');
  else if (cmd === 'interview-delete-confirm') void saveChange(draft => { draft.interviewReviews = (draft.interviewReviews || []).filter(item => item.id !== id); }, '删除面试分析 · ' + row.subject, 'interview', id);
  else if (cmd === 'interview-prompt') {
    const a = interviewReviewAnalysis(row);
    void copyText('请基于以下已脱敏材料分析「' + interviewLabel(row.kind) + '」：\n对象：' + row.subject + '\n岗位：' + row.role + '\n本地规则摘要：' + a.strengths + '\n待核：' + a.risks.join('；') + '\n原文：\n' + row.transcript, '已复制脱敏 AI 深度分析 Prompt');
  }
  return true;
}
