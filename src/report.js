let reportWeek = '';

function getReportPeriod() {
  return currentWorkspace().period || {start: '2026-11-01', end: '2026-12-31'};
}

function reportShift(iso, delta) {
  const date = new Date(iso + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function reportWeeks() {
  const period = getReportPeriod();
  const today = day();
  const limit = today < period.end ? today : period.end;
  const ranges = [];
  for (let from = period.start; from <= limit;) {
    const weekday = new Date(from + 'T12:00:00Z').getUTCDay();
    const sun = reportShift(from, (7 - weekday) % 7);
    const to = sun > period.end ? period.end : sun;
    ranges.push({from, to, cutoff: to > limit ? limit : to});
    from = reportShift(to, 1);
  }
  return ranges.reverse();
}

function reportGoals() {
  return goals().filter(role => Number.isInteger(role.target));
}

function reportQty(n) {
  return Number.isInteger(n) && n >= 0 ? String(n) : '待核';
}

function reportWeekData(range) {
  const pack = activePack();
  const ws = currentWorkspace();
  const period = getReportPeriod();
  const within = value => value && value >= range.from && value <= range.cutoff;
  const sources = new Map((pack.sources || []).map(source => [source.id, source]));
  const updates = (ds.history || []).filter(change => within(change.date))
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const sourceIds = new Set();
  const addSources = ids => {
    const refs = (ids || []).map(id => sources.get(id)).filter(s => s && s.date <= range.cutoff);
    refs.forEach(s => sourceIds.add(s.id));
    return refs.length;
  };
  const section = (title, items, empty) => [title, ...(items.length ? items.map(line => '• ' + line) : [empty])].join('\n');
  const mdSection = (title, items, empty) => ['## ' + title, ...(items.length ? items.map(line => '- ' + line) : [empty])].join('\n');

  const cases = new Map();
  for (const c of pack.cases || []) {
    if (within(c.asOf) && (c.sources?.length ? addSources(c.sources) : true)) {
      cases.set(c.id, {date: c.asOf, row: c, showPlan: range.cutoff >= pack.asOf});
    }
  }
  // Include earlier CSV imports without individual history, using only dated progress.
  for (const c of ds.cases) {
    if (within(c.asOf) && !cases.has(c.id)) cases.set(c.id, {date: c.asOf, row: c, showPlan: true});
  }
  const actions = new Map();
  for (const a of pack.actions || []) {
    if (within(a.asOf || pack.asOf) && (a.sources?.length ? addSources(a.sources) : true)) {
      actions.set(a.id, a);
    }
  }
  for (const h of updates) {
    if (h.type === 'case' && h.after && (!h.after.asOf || h.after.asOf <= range.cutoff)) {
      cases.set(h.id, {date: h.date, row: h.after, showPlan: true});
      addSources(h.after.sources);
    }
    if (h.type === 'action' && h.after) actions.set(h.id, h.after);
  }

  for (const id of cases.keys()) if (!ds.cases.some(c => c.id === id)) cases.delete(id);
  for (const id of actions.keys()) if (!ds.actions.some(a => a.id === id)) actions.delete(id);
  const caseLines = [...cases.values()].sort((a, b) => b.date.localeCompare(a.date)).map(({date, row, showPlan}) =>
    date.slice(5) + ' ' + row.name + ' · ' + [row.track, row.role].filter(Boolean).join(' ') + '，' + row.stage +
    (showPlan && row.next ? '。下一步 ' + row.next : '') + (showPlan && row.due ? '（计划 ' + row.due + '）' : '')
  );
  const plans = [...actions.values()].filter(a => !['已完成', '已关闭'].includes(a.status)).map(a => {
    addSources(a.sources);
    return a.title + '（' + a.status + (a.due ? '，计划 ' + a.due : '') + '）';
  });
  const changeLines = updates.filter(h => ['role', 'action'].includes(h.type)).map(h =>
    h.date.slice(5) + ' ' + h.summary + (h.after?.status ? '（' + h.after.status + '）' : '')
  );
  const statLines = (pack.stats || []).filter(s => {
    const dates = (s.sources || []).map(id => sources.get(id)?.date).filter(Boolean).sort();
    return within(s.asOf || dates[0]) && (s.sources?.length ? addSources(s.sources) : true);
  }).map(s => s.period + '，' + s.title + ' ' + s.value + s.unit + '。' + (s.detail || ''));

  const checks = [];
  for (const role of reportGoals()) {
    const history = (ds.history || []).filter(h => h.type === 'check' && h.id === role.key)
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const byWeek = [];
    const first = history.length ? history[0].before : ds.checks[role.key];
    if (first && within(first.asOf) && !(ds.personal && JSON.stringify(first) === JSON.stringify(packOf(ds.activeIndustry).initialChecks?.[role.key]))) byWeek.push(first);
    for (const item of history) {
      if (!item.after || item.date > range.cutoff || item.after.asOf > range.cutoff) continue;
      if (within(item.date) || within(item.after.asOf)) byWeek.push(item.after);
    }
    const c = byWeek.at(-1);
    if (!c) continue;
    const gap = Number.isInteger(c.hired) ? Math.max(0, role.target - c.hired) : null;
    checks.push(role.title + '，目标 ' + role.target + '，已发 ' + reportQty(c.issued) + '，签回 ' + reportQty(c.signed) +
      '，入职 ' + reportQty(c.hired) + '，差额 ' + reportQty(gap) + '（' + c.asOf + ' 核对，' + c.evidence + '）');
  }

  const owner = ws.ownerName || '招聘负责人';
  const periodTitle = period.label || (period.start + ' 至 ' + period.end);
  const sourceTitles = [...sourceIds].map(id => sources.get(id).title);

  const draft = [
    owner + '招聘周报 · ' + range.from + ' 至 ' + range.cutoff,
    ...(statLines.length ? [section('本周招聘复盘数据', statLines, '')] : []),
    section('候选人进展', caseLines, '本周暂无带日期的候选人节点。'),
    section('本周业绩核对 · ' + periodTitle, checks, '本周暂无已核对的周期累计数据。'),
    ...(changeLines.length ? [section('工作台跟进记录', changeLines, '')] : []),
    section('后续动作', plans, '本周暂无待推进的后续动作。'),
    ...(sourceTitles.length ? [section('依据', sourceTitles, '')] : [])
  ].join('\n\n');

  const markdown = [
    '# ' + owner + '招聘周报（' + range.from + ' 至 ' + range.cutoff + '）',
    ...(statLines.length ? [mdSection('本周招聘复盘数据', statLines, '')] : []),
    mdSection('候选人进展', caseLines, '本周暂无带日期的候选人节点。'),
    mdSection('本周业绩核对（' + periodTitle + '）', checks, '本周暂无已核对的周期累计数据。'),
    ...(changeLines.length ? [mdSection('工作台跟进记录', changeLines, '')] : []),
    mdSection('后续动作', plans, '本周暂无待推进的后续动作。'),
    ...(sourceTitles.length ? [mdSection('依据', sourceTitles, '')] : [])
  ].join('\n\n');

  return {draft, markdown, sourceIds: [...sourceIds]};
}

function reportEvidence(role, c) {
  const versions = (ds.history || []).filter(h => h.type === 'check' && h.id === role.key && h.before)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const previous = versions.map(({before: p}) => '<li>' + esc(p.asOf) + ' · 已发 ' + esc(reportQty(p.issued)) +
    '，签回 ' + esc(reportQty(p.signed)) + '，入职 ' + esc(reportQty(p.hired)) + ' · ' + esc(p.evidence) + '</li>');
  return '<div style="min-width:110px;max-width:290px;overflow-wrap:anywhere">' + esc(c.evidence || '待补依据') +
    (previous.length ? '<details><summary>历史核对（' + previous.length + '）</summary><ul>' + previous.join('') + '</ul></details>' : '') + '</div>';
}

function reportView() {
  const pack = activePack();
  const ws = currentWorkspace();
  const period = getReportPeriod();
  const ranges = reportWeeks();
  const defaultWeek = ranges[0];
  const selected = ranges.find(w => w.from === reportWeek) || defaultWeek;
  if (selected) reportWeek = selected.from;
  const weekly = selected ? reportWeekData(selected) : {draft: '本期尚未开始。', markdown: '', sourceIds: []};
  const rows = reportGoals().map(role => {
    const c = ds.checks[role.key] || {};
    const gap = Number.isInteger(c.hired) ? Math.max(0, role.target - c.hired) : null;
    return '<tr><td><strong>' + esc(role.title) + '</strong></td><td>' + esc(role.target) + '</td><td>' +
      esc(reportQty(c.issued)) + '</td><td>' + esc(reportQty(c.signed)) + '</td><td>' + esc(reportQty(c.hired)) +
      '</td><td>' + esc(reportQty(gap)) + '</td><td>' + esc(c.asOf || '待核对') + '</td><td>' + reportEvidence(role, c) +
      '</td><td><button class="btn" data-cmd="report-check" data-id="' + esc(role.key) + '">核对</button></td></tr>';
  }).join('');
  const opts = ranges.map(w => '<option value="' + esc(w.from) + '"' + (w.from === reportWeek ? ' selected' : '') + '>' +
    esc(w.from.slice(5) + ' 至 ' + w.to.slice(5)) + '</option>').join('');
  const planLinks = period.planSourceId ? srcLinks([period.planSourceId]) : '';
  return '<header class="page-head"><div><h1>周报与对账</h1><p>' + esc((ws.ownerName || '个人') + '招聘交付 · ' + period.start + ' 至 ' + period.end) + '</p></div></header>' +
    '<section class="panel"><div class="panel-head"><h2>周期累计对账</h2>' + planLinks + '</div>' +
    (period.note ? '<p class="muted compact">' + esc(period.note) + '</p>' : '') +
    '<div class="table-wrap"><table><thead><tr><th>岗位目标</th><th>入职目标</th><th>Offer 已发</th><th>已签回</th><th>已入职</th><th>入职差额</th><th>核对日</th><th>核对依据</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>' +
    '<section class="panel stack"><div class="panel-head"><h2>招聘周报草稿</h2></div><div class="toolbar">' +
    '<label>业务核对日 ' + esc(day()) + ' · 报告周 <select id="report-week">' + opts + '</select></label>' +
    '<button class="btn" data-cmd="report-copy">复制草稿</button>' +
    '<button class="btn" data-cmd="report-export">导出 TXT</button>' +
    '<button class="btn" data-cmd="report-export-md">导出 Markdown</button>' +
    '<button class="btn primary" data-cmd="report-webhook-open">📡 推送飞书/钉钉群</button></div>' +
    '<div id="report-preview" tabindex="0" style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.85;font-size:14px">' + esc(weekly.draft) + '</div>' +
    (weekly.sourceIds.length ? '<h3 class="sources-heading">周报依据</h3>' + srcLinks(weekly.sourceIds) : '') + '</section>';
}

function reportCheckDialog(key) {
  const period = getReportPeriod();
  const role = reportGoals().find(r => r.key === key);
  if (!role) return;
  const c = ds.checks[key] || {};
  const max = day() < period.end ? (day() < period.start ? period.end : day()) : period.end;
  const input = (name, label) => '<label class="field">' + label + '<input type="number" name="' + name +
    '" min="0" step="1" placeholder="待核" value="' + esc(c[name] ?? '') + '"></label>';
  openDialog(
    '核对周期累计 · ' + role.title,
    '<p class="muted compact">填入自 ' + esc(period.start) + ' 至核对日的累计人数。已核为零填 0，尚未查到依据可留空。</p>' +
    '<form id="report-form" data-key="' + esc(key) + '"><div class="form-grid">' +
    input('issued', 'Offer 已发人数') + input('signed', 'Offer 签回人数') + input('hired', '实际入职人数') +
    '<label class="field">核对日期<input name="asOf" type="date" required min="' + esc(period.start) +
    '" max="' + esc(max) + '" value="' + esc(c.asOf || max) + '"></label>' +
    '<label class="field wide">核对依据<textarea name="evidence" rows="3" required placeholder="例如招聘系统审批记录、Offer 签回台账或入职花名册名称与日期">' +
    esc(c.evidence || '') + '</textarea></label></div><p id="report-errors" class="form-note" role="alert"></p>' +
    '<div class="form-actions"><button type="button" class="btn" data-cmd="report-cancel">取消</button><button type="submit" class="primary">保存核对</button></div></form>'
  );
}

async function reportSave(form) {
  if (!form.reportValidity()) return;
  const period = getReportPeriod();
  const role = reportGoals().find(item => item.key === form.dataset.key);
  if (!role) return;
  const fd = new FormData(form);
  const c = {asOf: String(fd.get('asOf')), evidence: String(fd.get('evidence') || '').trim()};
  for (const key of ['issued', 'signed', 'hired']) {
    const raw = String(fd.get(key) || '').trim();
    c[key] = raw === '' ? null : Number(raw);
    if (raw !== '' && (!Number.isSafeInteger(c[key]) || c[key] < 0)) {
      document.getElementById('report-errors').textContent = '人数请填写非负整数，未知人数留空。';
      return;
    }
  }
  const maxDate = day() < period.end ? day() : period.end;
  if (!c.evidence || c.asOf < period.start || c.asOf > period.end || (day() >= period.start && c.asOf > maxDate)) {
    document.getElementById('report-errors').textContent = '请填写核对依据，并选择本期内的有效核对日期。';
    return;
  }
  const previous = ds.checks[role.key];
  if (previous && ['asOf', 'evidence', 'issued', 'signed', 'hired'].every(k => previous[k] === c[k])) {
    closeDialog();
    notify('这次核对与已保存的记录一致');
    return;
  }
  await saveChange(draft => { draft.checks[role.key] = c; }, '核对' + role.title + '周期累计（' + c.asOf + '）', 'check', role.key);
}

async function reportCopy(value) {
  await copyText(value, '周报草稿已复制');
}

function openWebhookPushDialog(text) {
  const savedUrl = localStorage.getItem(STORE + '.webhook') || '';
  openDialog(
    '推送周报到飞书 / 钉钉 / 企业微信群',
    '<p class="muted compact">填入群自定义机器人的 Webhook 地址（仅保存在本机浏览器）。支持飞书（open.feishu.cn）、钉钉与企业微信格式自动适配。</p>' +
    '<form id="webhook-form" class="blockgap"><div class="form-grid">' +
    '<label class="field wide"><span>群机器人 Webhook URL *</span><input name="url" type="url" required placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..." value="' + esc(savedUrl) + '"></label>' +
    '</div><p id="webhook-status" class="form-note" role="alert"></p>' +
    '<div class="form-actions"><button type="button" class="btn" data-cmd="report-cancel">取消</button><button type="button" class="btn" id="webhook-copy-curl">复制 curl 命令（防跨域备用）</button><button type="submit" class="btn primary">立即发送</button></div></form>'
  );
  const form = document.querySelector('#webhook-form');
  const buildPayload = url => {
    if (/dingtalk/i.test(url)) return {msgtype: 'markdown', markdown: {title: '招聘周报', text}};
    if (/qyapi\.weixin/i.test(url)) return {msgtype: 'markdown', markdown: {content: text}};
    return {msg_type: 'text', content: {text}};
  };
  document.querySelector('#webhook-copy-curl')?.addEventListener('click', () => {
    const url = form.elements.url.value.trim() || 'https://open.feishu.cn/open-apis/bot/v2/hook/YOUR_TOKEN';
    const payload = JSON.stringify(buildPayload(url));
    const cmd = 'curl -X POST "' + url + '" -H "Content-Type: application/json" -d \'' + payload.replace(/'/g, "'\\''") + "'";
    void copyText(cmd, '已复制 curl 推送命令');
  });
  form?.addEventListener('submit', async ev => {
    ev.preventDefault();
    const url = form.elements.url.value.trim();
    if (!/^https:\/\/[^\s]+$/.test(url)) { notify('请输入有效的 https:// Webhook 地址'); return; }
    localStorage.setItem(STORE + '.webhook', url);
    const statusEl = document.querySelector('#webhook-status');
    statusEl.textContent = '正在发送...';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(buildPayload(url))
      });
      if (!res.ok) throw Error('HTTP ' + res.status);
      closeDialog();
      notify('周报已成功推送到群机器人！');
    } catch {
      statusEl.textContent = '浏览器直连被目标平台 CORS 跨域策略拦截。请点击下方「复制 curl 命令」，或使用项目 adapters/feishu-hire.mjs 本地转发。';
    }
  });
}

function reportEvent(cmd, id) {
  if (cmd === 'report-check') { reportCheckDialog(id); return true; }
  if (cmd === 'report-cancel') { closeDialog(); return true; }
  if (!['report-copy', 'report-export', 'report-export-md', 'report-webhook-open'].includes(cmd)) return false;
  const preview = document.getElementById('report-preview');
  if (!preview) return false;
  if (cmd === 'report-webhook-open') { openWebhookPushDialog(preview.textContent); return true; }
  const ws = currentWorkspace();
  const prefix = (ws.ownerName || 'HR') + '招聘周报_';
  if (cmd === 'report-copy') { void reportCopy(preview.textContent); return true; }
  if (cmd === 'report-export') {
    downloadFile(prefix + reportWeek + '.txt', '\uFEFF' + preview.textContent, 'text/plain;charset=utf-8');
    return true;
  }
  const ranges = reportWeeks();
  const selected = ranges.find(w => w.from === reportWeek) || ranges[0];
  const md = selected ? reportWeekData(selected).markdown : preview.textContent;
  downloadFile(prefix + reportWeek + '.md', md, 'text/markdown;charset=utf-8');
  return true;
}

document.addEventListener('change', event => {
  if (event.target.id === 'report-week') {
    reportWeek = event.target.value;
    render();
  }
});

document.addEventListener('submit', event => {
  if (event.target.id !== 'report-form') return;
  event.preventDefault();
  void reportSave(event.target);
});
