'use strict';
const seed = JSON.parse(document.querySelector('#seed').textContent);
const STORE = seed.workspace?.storageKey || 'ai-recruiting-workbench.demo.v1';

function packOf(industryId) {
  if (industryId && industryId !== 'tech-ai' && seed.presets?.demoPacks?.[industryId]) {
    return seed.presets.demoPacks[industryId];
  }
  return {
    workspace: seed.workspace,
    asOf: seed.asOf,
    scope: seed.scope,
    sources: seed.sources,
    roles: seed.roles,
    business: seed.business,
    cases: seed.cases,
    actions: seed.actions,
    stats: seed.stats,
    initialChecks: seed.initialChecks || {}
  };
}

function migrateWorkspace(state) {
  if (state.personal == null && state.customWorkspace?.org) startPersonal(state);
  if (!Array.isArray(state.interviewReviews)) state.interviewReviews = [];
  return state;
}

function activePack(state = ds) {
  const pack = packOf(state?.activeIndustry || 'tech-ai');
  if (!state?.personal) return pack;
  const ws = pack.workspace;
  return {
    workspace: {...ws, highlights: [], pinnedActions: [], subtitle: '', period: {
      title: '周期入职目标', start: ws.period.start, end: ws.period.end, label: ws.period.label
    }},
    asOf: businessDay(state), sources: [], cases: [], actions: [], roles: [], stats: [],
    scope: '只显示本工作台保留、录入和导入的记录。',
    business: state.roles.filter(r => r.focus || r.notes).map(r => ({
      id: r.id, title: r.title, roles: [r.track || '招聘'], context: r.notes || r.focus,
      focus: r.focus || '与用人方核对交付标准及必要条件',
      question: '请结合一个与「' + (r.focus || r.title) + '」相关的项目，说明个人职责、关键取舍和可核实的交付结果。', sources: []
    }))
  };
}

function currentWorkspace(state = ds) {
  const base = activePack(state).workspace || {};
  const custom = state?.customWorkspace || {};
  const period = {...(base.period || {})};
  if (custom.periodStart) period.start = custom.periodStart;
  if (custom.periodEnd) period.end = custom.periodEnd;
  if (custom.periodStart && custom.periodEnd) {
    period.label = custom.periodStart.slice(5).replace('-', '.') + ' — ' + custom.periodEnd.slice(5).replace('-', '.');
  }
  return {
    ...base,
    ...(custom.org ? {org: custom.org} : {}),
    ...(custom.ownerName ? {ownerName: custom.ownerName, ownerAvatar: custom.ownerName.slice(0, 1)} : {}),
    ...(custom.ownerRole ? {ownerRole: custom.ownerRole} : {}),
    ...(custom.subtitle ? {subtitle: custom.subtitle} : {}),
    period
  };
}

const emptyState = (industryId = 'tech-ai') => {
  const pack = packOf(industryId);
  return {
    version: 1,
    personal: false,
    cleanSlate: false,
    activeIndustry: industryId,
    customWorkspace: {},
    customTemplates: [],
    workflows: {},
    interviewReviews: structuredClone(seed.interviewReviews || []),
    revision: 'initial',
    roles: structuredClone(pack.roles),
    cases: structuredClone(pack.cases),
    actions: structuredClone(pack.actions),
    checks: structuredClone(pack.initialChecks || {}),
    history: []
  };
};

let ds = emptyState('tech-ai');
if (seed.workflowSetup && validWorkflows(seed.workflowSetup.workflows)) {
  ds.customTemplates = seed.workflowSetup.customTemplates || [];
  ds.workflows = seed.workflowSetup.workflows || {};
}
let storageError = '';
let linkedFileHandle = null;
let linkedFileName = '';
let lastSavedAt = '';
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

const CLOUD_KEY = STORE + '.cloud.v1';

function getCloudConfig() {
  try {
    return JSON.parse(localStorage.getItem(CLOUD_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveCloudConfig(cfg) {
  try {
    localStorage.setItem(CLOUD_KEY, JSON.stringify(cfg));
  } catch {}
}

function updateSaveIndicator(msg) {
  const el = document.querySelector('#save-status-text');
  if (!el) return;
  if (msg) { el.textContent = msg; return; }
  const cloud = getCloudConfig();
  if (linkedFileName) {
    el.textContent = '已同步 · ' + linkedFileName + (lastSavedAt ? ' (' + lastSavedAt + ')' : '');
  } else if (cloud.token && cloud.gistId && cloud.autoPush) {
    el.textContent = lastSavedAt ? '☁ 已云同步 ' + lastSavedAt : '☁ 云同步已开启';
  } else {
    el.textContent = lastSavedAt ? '已存本机 ' + lastSavedAt : '已自动存本机';
  }
}

async function pushToCloudGist({silent = false} = {}) {
  const cfg = getCloudConfig();
  if (!cfg.token) {
    if (!silent) notify('请先配置 GitHub Token（仅需 gist 权限）');
    return false;
  }
  const headers = {
    Authorization: 'Bearer ' + cfg.token,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };
  let lcPayload = null;
  try { lcPayload = JSON.parse(localStorage.getItem(STORE + '.lifecycle.v1') || 'null'); } catch {}
  if (lcPayload) {
    delete lcPayload.flowDrafts;
    delete lcPayload.flowPerson;
  }
  const content = JSON.stringify({
    format: STORE,
    exportedAt: new Date().toISOString(),
    state: ds,
    lifecycle: lcPayload
  }, null, 2);

  try {
    const body = JSON.stringify({
      description: 'AI Recruiting Workbench Cloud Sync (Private)',
      public: false,
      files: {'ai-recruiting-workbench-sync.json': {content}}
    });
    const url = cfg.gistId
      ? 'https://api.github.com/gists/' + encodeURIComponent(cfg.gistId)
      : 'https://api.github.com/gists';
    const method = cfg.gistId ? 'PATCH' : 'POST';
    const res = await fetch(url, {method, headers, body});
    if (!res.ok) throw Error('GitHub API HTTP ' + res.status);
    const data = await res.json();
    if (data.id && data.id !== cfg.gistId) {
      cfg.gistId = data.id;
      saveCloudConfig(cfg);
    }
    lastSavedAt = new Date().toTimeString().slice(0, 5);
    updateSaveIndicator();
    if (!silent) notify('已推送到私有 GitHub Gist 云端（ID: ' + cfg.gistId.slice(0, 8) + '...）');
    return true;
  } catch (e) {
    if (!silent) notify('云端推送失败：' + (e.message || '请检查 Token 权限（需勾选 gist）'));
    return false;
  }
}

async function pullFromCloudGist({silent = false} = {}) {
  const cfg = getCloudConfig();
  if (!cfg.token) {
    if (!silent) notify('请先填写 GitHub Token');
    return false;
  }
  const headers = {
    Authorization: 'Bearer ' + cfg.token,
    Accept: 'application/vnd.github+json'
  };
  try {
    let gistId = (cfg.gistId || '').trim();
    if (!gistId) {
      const listRes = await fetch('https://api.github.com/gists?per_page=30', {headers});
      if (!listRes.ok) throw Error('GitHub API HTTP ' + listRes.status);
      const list = await listRes.json();
      const found = (list || []).find(g => g.files && g.files['ai-recruiting-workbench-sync.json']);
      if (!found) throw Error('未在你的账号下找到工作台云同步 Gist，请先在原设备点一次「上传到云端」。');
      gistId = found.id;
      cfg.gistId = gistId;
      saveCloudConfig(cfg);
    }
    const res = await fetch('https://api.github.com/gists/' + encodeURIComponent(gistId), {headers});
    if (!res.ok) throw Error('GitHub API HTTP ' + res.status);
    const data = await res.json();
    const fileObj = data.files?.['ai-recruiting-workbench-sync.json'] || Object.values(data.files || {})[0];
    if (!fileObj?.content) throw Error('云端 Gist 内容为空');
    const decoded = JSON.parse(fileObj.content);
    const incoming = decoded?.state || decoded;
    if (!validState(incoming)) throw Error('云端数据格式校验未通过');
    if (decoded.lifecycle && typeof decoded.lifecycle === 'object') {
      try {
        const incomingDrafts = {...decoded.lifecycle, flowDrafts: lcState.flowDrafts || {}, flowPerson: ''};
        localStorage.setItem(STORE + '.lifecycle.v1', JSON.stringify(incomingDrafts));
        if (typeof restoreLcState === 'function') restoreLcState();
      } catch {}
    }
    await saveChange(d => Object.assign(d, structuredClone(incoming)), '从 GitHub Gist 云端拉取同步', 'restore', 'cloud-gist');
    lastSavedAt = new Date().toTimeString().slice(0, 5);
    updateSaveIndicator();
    if (!silent) notify('已从云端拉取最新招聘数据！');
    return true;
  } catch (e) {
    if (!silent) notify('云端拉取失败：' + (e.message || '请检查网络与 Token'));
    return false;
  }
}

async function writeLinkedFile(payload) {
  if (!linkedFileHandle) return;
  try {
    const writable = await linkedFileHandle.createWritable();
    await writable.write(JSON.stringify(payload, null, 2));
    await writable.close();
  } catch {
    linkedFileHandle = null;
    linkedFileName = '';
    updateSaveIndicator('本地文件同步已断开（数据仍保存在浏览器）');
  }
}

async function bindLocalSyncFile(mode = 'save') {
  if (typeof window.showSaveFilePicker !== 'function' && typeof window.showOpenFilePicker !== 'function') {
    notify('当前浏览器不支持直接绑定磁盘文件，请使用新版 Chrome / Edge，或使用「导出 JSON / 下载专属 HTML」。');
    return;
  }
  try {
    const ws = currentWorkspace();
    let handle;
    if (mode === 'open' && window.showOpenFilePicker) {
      [handle] = await window.showOpenFilePicker({
        types: [{description: '招聘工作台数据文件 (JSON)', accept: {'application/json': ['.json']}}]
      });
      const file = await handle.getFile();
      const decoded = JSON.parse(await file.text());
      const incoming = decoded?.state || decoded;
      if (!validState(incoming)) throw Error('文件内容不是有效的工作台数据。');
      linkedFileHandle = handle;
      linkedFileName = handle.name;
      await saveChange(d => Object.assign(d, structuredClone(incoming)), '从本地文件载入并绑定同步：' + handle.name, 'restore', 'file-sync');
    } else {
      handle = await window.showSaveFilePicker({
        suggestedName: (ws.org || '我的招聘BP') + '_工作台数据.json',
        types: [{description: '招聘工作台数据文件 (JSON)', accept: {'application/json': ['.json']}}]
      });
      linkedFileHandle = handle;
      linkedFileName = handle.name;
      await writeLinkedFile({format: STORE, exportedAt: new Date().toISOString(), state: ds});
      lastSavedAt = new Date().toTimeString().slice(0, 5);
      updateSaveIndicator();
      notify('已绑定本地文件「' + handle.name + '」，后续每次修改将自动同步写入磁盘！');
    }
  } catch (e) {
    if (e?.name !== 'AbortError') notify('绑定失败：' + (e.message || '请重试'));
  }
}

function exportStandaloneHtml() {
  try {
    const pack = activePack();
    const ws = currentWorkspace();
    const customSeed = {
      workspace: ws,
      asOf: pack.asOf || day(),
      roles: ds.roles,
      business: pack.business || [],
      cases: ds.cases,
      actions: ds.actions,
      interviewReviews: ds.interviewReviews || [],
      stats: pack.stats || [],
      scope: pack.scope || '',
      initialChecks: ds.checks || {},
      sources: pack.sources || [],
      presets: seed.presets || {},
      workflowSetup: {
        workflows: ds.workflows || {}, customTemplates: ds.customTemplates || [],
        industry: lcState.industryId, role: lcState.roleId, track: lcState.track
      }
    };
    const clone = document.documentElement.cloneNode(true);
    const seedEl = clone.querySelector('#seed');
    if (seedEl) seedEl.textContent = JSON.stringify(customSeed).replace(/</g, '\\u003c');
    const viewEl = clone.querySelector('#view');
    if (viewEl) viewEl.innerHTML = '';
    const dlgEl = clone.querySelector('#dialog-body');
    if (dlgEl) dlgEl.innerHTML = '';
    const html = '<!doctype html>\n' + clone.outerHTML;
    downloadFile((ws.org || '我的') + '_招聘BP工作台_' + day() + '.html', html, 'text/html;charset=utf-8');
    notify('已打包生成你的专属离线工作台 (.html)，双击即可在任何电脑打开使用！');
  } catch (e) {
    notify('打包失败：' + (e.message || '请重试'));
  }
}

function syncChrome() {
  const ws = currentWorkspace();
  const ind = (seed.presets?.industries || []).find(i => i.id === (ds.activeIndustry || 'tech-ai'));
  document.title = [ws.ownerName, ws.productName || 'HireKit'].filter(Boolean).join(' · ');
  document.querySelector('#brand-org').textContent = ws.org || '团队空间';
  document.querySelector('#brand-product').textContent = ws.productName || 'HireKit';
  document.querySelector('#owner-avatar').textContent = ws.ownerAvatar || (ws.ownerName || 'HR').slice(0, 1);
  document.querySelector('#owner-name').textContent = ws.ownerName || '招聘负责人';
  document.querySelector('#owner-role').textContent = ws.ownerRole || '招聘 BP';
  const badge = document.querySelector('#industry-badge');
  if (badge && ind) badge.textContent = ind.name;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function day() { return businessDay(ds); }

function businessDay(state) {
  if (state.customWorkspace?.businessDate) return state.customWorkspace.businessDate;
  const ws = packOf(state.activeIndustry).workspace;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ws.timeZone || 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function daysBetween(isoA, isoB) {
  if (!isoA || !isoB) return 0;
  const a = Date.parse(isoA + 'T00:00:00Z');
  const b = Date.parse(isoB + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function plain(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function validState(v) {
  if (!plain(v) || v.version !== 1 || typeof v.revision !== 'string' || !plain(v.checks) || !Array.isArray(v.history)) return false;
  if (!validWorkflows(v.workflows)) return false;
  if (v.customWorkspace != null && !plain(v.customWorkspace)) return false;
  if (v.customTemplates != null && !Array.isArray(v.customTemplates)) return false;
  if (v.interviewReviews != null && (!Array.isArray(v.interviewReviews) || v.interviewReviews.some(r =>
    !plain(r) || typeof r.id !== 'string' || !r.id || !['self', 'interviewer', 'colleague'].includes(r.kind) ||
    typeof r.subject !== 'string' || typeof r.role !== 'string' || typeof r.track !== 'string' ||
    typeof r.date !== 'string' || typeof r.relatedPerson !== 'string' || typeof r.privacy !== 'string' ||
    typeof r.resumeText !== 'string' || typeof r.transcript !== 'string' || typeof r.notes !== 'string' ||
    (r.resumeFileName != null && typeof r.resumeFileName !== 'string') ||
    (r.resumeParseNote != null && typeof r.resumeParseNote !== 'string') ||
    (r.aiAnalysis != null && typeof r.aiAnalysis !== 'string') ||
    (r.aiAnalyzedAt != null && typeof r.aiAnalyzedAt !== 'string')
  ))) return false;
  const pack = packOf(v.activeIndustry || 'tech-ai');
  const sourceIDs = new Set((pack.sources || []).map(s => s.id));
  for (const [key, name] of [['roles', 'title'], ['cases', 'name'], ['actions', 'title']]) {
    if (!Array.isArray(v[key]) || !v[key].every(r =>
      plain(r) && typeof r.id === 'string' && r.id.length > 0 && typeof r[name] === 'string' &&
      (!r.sources || (Array.isArray(r.sources) && r.sources.every(s => sourceIDs.has(s))))
    )) return false;
    const texts = ['track', 'stage', 'status', 'asOf', 'due', 'scope', 'priority', 'focus', 'role', 'notes', 'reason', 'owner', 'next', 'linkedRoleId', 'localEvidence', 'phone', 'channel', 'expectedSalary', 'interviewer', 'department', 'city', 'salaryBand', 'externalId', 'sourceSystem', 'stageRaw', 'resumeUrl'];
    if (v[key].some(r => texts.some(k => r[k] != null && typeof r[k] !== 'string'))) return false;
    const ids = new Set(v[key].map(r => r.id));
    if (ids.size !== v[key].length) return false;
    if (!v.cleanSlate && pack[key].some(r => !ids.has(r.id))) return false;
  }
  if (v.personal && v.roles.some(r => r.key && (!Number.isSafeInteger(r.target) || r.target < 0 || r.target > 9999))) return false;
  if (!v.cleanSlate) {
    for (const role of pack.roles.filter(r => r.key)) {
      const row = v.roles.find(r => r.id === role.id);
      if (!row || row.key !== role.key || row.target !== role.target || v.roles.filter(r => r.key === role.key).length !== 1) return false;
    }
  }
  for (const [key, r] of Object.entries(v.checks)) {
    if (!(v.personal ? v.roles : pack.roles).some(role => role.key === key) || !plain(r) || typeof r.evidence !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.asOf) ||
      ['hired', 'issued', 'signed'].some(k => r[k] !== null && (!Number.isSafeInteger(r[k]) || r[k] < 0))) return false;
  }
  return v.history.every(h => plain(h) && typeof h.date === 'string' && typeof h.at === 'string' && typeof h.summary === 'string');
}

try {
  const saved = localStorage.getItem(STORE);
  if (saved) {
    const decoded = JSON.parse(saved);
    if (!validState(decoded)) throw Error();
    ds = migrateWorkspace(decoded);
  }
} catch {
  storageError = '浏览器中的工作台数据暂时无法读取。可在「资料与备份」恢复备份或重置为示例数据。';
}

const dialog = document.querySelector('#dialog');
let dialogRevision = null;

function notify(msg) {
  const toast = document.querySelector('#toast');
  toast.textContent = msg;
  toast.classList.add('on');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove('on'), 3400);
}

function openDialog(title, html) {
  document.querySelector('#dialog-body').innerHTML =
    '<div class="dialog-top"><h2 id="dlg-title">' + esc(title) + '</h2><button class="dismiss" data-cmd="close" aria-label="关闭">×</button></div>' + html;
  dialog.setAttribute('aria-labelledby', 'dlg-title');
  dialogRevision = ds.revision;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function closeDialog() {
  if (dialog.open) dialog.close();
  dialogRevision = null;
}

dialog.addEventListener('close', () => { dialogRevision = null; });
dialog.addEventListener('click', e => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
  }
});

function rowState(data, type, id) {
  if (type === 'workflow') return data.workflows?.[id] ?? null;
  if (type === 'check') return data.checks[id] ?? null;
  if (type === 'interview') return (data.interviewReviews || []).find(r => r.id === id) ?? null;
  const arr = {role: 'roles', case: 'cases', action: 'actions'}[type];
  return arr ? data[arr].find(r => r.id === id) ?? null : null;
}

async function saveChange(mutator, summary, type, id) {
  const expected = dialog.open ? dialogRevision : ds.revision;
  async function commit() {
    try {
      const raw = localStorage.getItem(STORE);
      if (storageError && !['restore', 'reset', 'switch-industry'].includes(type)) {
        notify(storageError);
        return false;
      }
      let latest = ds;
      if (raw && !storageError) {
        latest = migrateWorkspace(JSON.parse(raw));
        if (!validState(latest)) throw Error('无法读取当前版本，请先恢复备份或重置。');
      }
      if (latest.revision !== expected && !['reset', 'switch-industry'].includes(type)) {
        ds = latest;
        closeDialog();
        render();
        notify('另一页面已保存更新，请打开最新记录再编辑。');
        return false;
      }
      const draft = structuredClone(latest);
      const before = rowState(latest, type, id);
      if (type === 'restore') for (const key of Object.keys(draft)) delete draft[key];
      if (mutator(draft) === false) return false;
      if (type === 'restore') migrateWorkspace(draft);
      if (typeof summary === 'function') summary = summary();
      const after = rowState(draft, type, id);
      const at = new Date().toISOString();
      if (!['reset', 'switch-industry'].includes(type)) {
        draft.history.push({date: day(), at, type, id, summary, before, after: after ? structuredClone(after) : null});
      }
      draft.revision = crypto.randomUUID();
      if (!validState(draft)) throw Error('记录格式有误，请检查内容。');
      localStorage.setItem(STORE, JSON.stringify(draft));
      ds = draft;
      storageError = '';
      lastSavedAt = new Date().toTimeString().slice(0, 5);
      await writeLinkedFile({format: STORE, exportedAt: new Date().toISOString(), state: draft});
      if (type !== 'restore' && getCloudConfig().token && getCloudConfig().autoPush) {
        void pushToCloudGist({silent: true});
      }
      closeDialog();
      syncChrome();
      updateSaveIndicator();
      render();
      notify(type === 'reset' ? '已重置为示例数据' : type === 'switch-industry' ? summary : '已保存到本机');
      return true;
    } catch (e) {
      notify(e.name === 'QuotaExceededError' ? '浏览器存储空间不足，请先导出备份。' : (e.message || '保存失败，请检查本地存储权限。'));
      return false;
    }
  }
  return navigator.locks?.request ? navigator.locks.request(STORE, commit) : commit();
}

window.addEventListener('storage', e => {
  if (e.key !== STORE || !e.newValue) return;
  try {
    const incoming = JSON.parse(e.newValue);
    if (validState(incoming)) {
      ds = migrateWorkspace(incoming);
      syncChrome();
      render();
      if (dialog.open) notify('另一页面已更新数据。');
    }
  } catch {}
});

function srcLinks(ids) {
  const sources = activePack().sources || [];
  const list = (ids || []).map(id => sources.find(s => s.id === id)).filter(Boolean);
  if (!list.length) return '';
  return '<div class="source-buttons">' + list.map(s =>
    s.url
      ? '<a class="source-btn" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>'
      : '<span class="source-btn static">' + esc(s.title) + '</span>'
  ).join('') + '</div>';
}

function downloadFile(name, content, type) {
  const u = URL.createObjectURL(new Blob([content], {type}));
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}

async function copyText(text, okMsg = '已复制到剪贴板') {
  try {
    await navigator.clipboard.writeText(text);
    notify(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    notify(okMsg);
  }
}

function exportBackup() {
  const ws = currentWorkspace();
  const prefix = (ws.ownerName || 'HR') + '_招聘BP工作台备份_';
  downloadFile(prefix + day() + '.json', JSON.stringify({format: STORE, exportedAt: new Date().toISOString(), state: ds}, null, 2), 'application/json;charset=utf-8');
  notify('已导出工作台备份');
}

// RFC-4180 CSV parser + Excel-safe exporter
function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim()); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some(x => x !== '')) rows.push(row);
      row = []; cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some(x => x !== '')) rows.push(row);
  return rows;
}

function exportCasesCsv() {
  const ws = currentWorkspace();
  const header = ['候选人姓名', '招聘类型', '应聘岗位', '当前阶段', '联系方式', '来源渠道', '期望薪资', '对接面试官', '进展日期', '跟进日', '下一步', '进展记录', '来源系统', '外部ID', '原始招聘阶段', '部门', '城市', '简历链接'];
  const lines = [header, ...ds.cases.map(c => [c.name, c.track, c.role, c.stage, c.phone || '', c.channel || '', c.expectedSalary || '', c.interviewer || '', c.asOf, c.due, c.next, c.notes, c.sourceSystem || '', c.externalId || '', c.stageRaw || '', c.department || '', c.city || '', c.resumeUrl || ''])]
    .map(r => r.map(csvCell).join(',')).join('\r\n');
  downloadFile((ws.org || '招聘') + '_候选人台账_' + day() + '.csv', '\uFEFF' + lines, 'text/csv;charset=utf-8');
  notify('已导出 Excel 兼容 CSV 台账（' + ds.cases.length + ' 人）');
}

function downloadCsvTemplate() {
  const sample = [
    ['候选人姓名', '招聘类型', '应聘岗位', '当前阶段', '联系方式', '来源渠道', '期望薪资', '对接面试官', '进展日期', '跟进日', '下一步', '进展记录', '来源系统', '外部ID', '原始招聘阶段', '部门', '城市', '简历链接'],
    ['张明远', '社招', '后端开发工程师', '一面通过', '138****0001', 'BOSS直聘', '18K·14薪', '陈工', day(), reportShift(day(), 2), '协调业务总监安排复试', '5年Java高并发经验，一面算法与数据库扎实', '', '', '', '', '', ''],
    ['林小语', '校招', '产品经理', '待筛选', '139****0002', '校招官网', '12K', '周经理', day(), reportShift(day(), 1), '电话初筛核实实习产出', '2027届应届生，有2段SaaS产品实习', '', '', '', '', '', '']
  ].map(r => r.map(csvCell).join(',')).join('\r\n');
  downloadFile('候选人批量导入模板.csv', '\uFEFF' + sample, 'text/csv;charset=utf-8');
  notify('已下载 CSV 导入模板');
}

function detectHrisSource(headers) {
  const joined = headers.join('|');
  if (/投递职位|招聘阶段|投递渠道|飞书/.test(joined)) return 'feishu';
  if (/应聘职位|用人部门|简历来源/.test(joined)) return 'moka';
  if (/牛人|沟通过|活跃时间/.test(joined)) return 'boss';
  if (/候选人姓名|应聘岗位|当前阶段/.test(joined)) return 'workbench';
  return 'generic';
}

function normalizeHrisStage(rawStage) {
  const s = String(rawStage || '').trim();
  if (!s) return '待筛选';
  const rules = [
    [/已退出|放弃|爽约/, '已退出'],
    [/终面未通过|HR面未通过|Offer\s*拒绝|拒签/i, '终面未通过'],
    [/未通过|不通过|淘汰|不匹配/, '已淘汰'],
    [/待复试|待二面|复试待安排/, '一面通过'],
    [/已入职|报到成功|已转正/, '已入职'],
    [/Offer\s*已签|已接受\s*Offer|待入职|拟入职/i, 'Offer 已签回'],
    [/Offer\s*已发|已发\s*Offer|待确认\s*Offer|Offer\s*沟通/i, 'Offer 已发'],
    [/录用审批|审批中|定薪审批|谈薪/, '录用审批中'],
    [/终面通过|HR面通过/, '终面通过'],
    [/终面待反馈|待终面反馈/, '终面待反馈'],
    [/待终面|终面已排期|安排终面/, '待终面'],
    [/二面通过|复试通过/, '二面通过'],
    [/复试待反馈|二面待反馈/, '复试待反馈'],
    [/复试|二面|三面/, '复试已排期'],
    [/一面通过|初试通过/, '一面通过'],
    [/一面待反馈|初试待反馈/, '一面待反馈'],
    [/一面|初试|待面试|已约面/, '待一面'],
    [/邀约|沟通中|待联系|已联系/, '邀约中'],
    [/暂缓|挂起|人才库/, '暂缓'],
    [/初筛|用人部门筛选|简历筛选|待筛选|新简历/, '待筛选']
  ];
  for (const [re, target] of rules) {
    if (re.test(s)) return target;
  }
  return s;
}

const hrisSourceLabels = {
  feishu: '飞书招聘 (Feishu Hire)',
  moka: 'Moka / 北森 HRIS',
  boss: 'BOSS直聘 / 猎聘',
  workbench: '本工作台标准表',
  generic: '通用招聘表格'
};

document.querySelector('#csv-upload').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const rawText = await file.text();
    const rows = parseCsv(rawText);
    if (rows.length < 2) throw Error('表格至少需要包含表头与一行数据。');
    const hdrRaw = rows[0];
    const hdr = hdrRaw.map(h => h.toLocaleLowerCase());
    const sourceType = detectHrisSource(hdrRaw);
    const col = (...names) => {
      for (const n of names) if (hdr.includes(n)) return hdr.indexOf(n);
      return hdr.findIndex(h => names.some(n => h.includes(n)));
    };
    const idx = {
      name: col('候选人姓名', '牛人姓名', '姓名', 'name'),
      track: col('招聘类型', '类型', 'track'),
      role: col('投递职位', '应聘岗位', '应聘职位', '沟通职位', '职位', '岗位', 'role'),
      stage: col('招聘阶段', '当前阶段', '阶段', '状态', 'stage'),
      phone: col('手机', '电话', '微信', '联系', 'phone'),
      channel: col('来源渠道', '投递渠道', '招聘渠道', '渠道', 'channel'),
      expectedSalary: col('期望薪资', '薪资', 'salary'),
      interviewer: col('面试官', '负责人', 'interviewer'),
      asOf: col('最新进展时间', '进展日期', '确认日期', '更新时间', '投递时间', '日期', 'asof'),
      due: col('跟进日', '下次', 'due'),
      next: col('下一步', '待办', '动作', 'next'),
      notes: col('备注', '记录', '评语', '面试评价', 'notes'),
      sourceSystem: col('来源系统', '来源平台', 'sourceSystem'),
      externalId: col('外部id', '飞书外部id', 'externalId'),
      stageRaw: col('原始招聘阶段', 'stageRaw'),
      department: col('部门', '用人部门', 'department'),
      city: col('城市', '工作地点', 'city'),
      resumeUrl: col('简历链接', '简历url', 'resumeUrl')
    };
    if (idx.name < 0 || idx.role < 0) {
      throw Error('未识别到「姓名」或「岗位/职位」列（当前表头：' + hdrRaw.slice(0, 6).join(' / ') + '）。');
    }
    const norm = s => String(s ?? '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
    const parseIso = v => {
      const m = String(v || '').match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
      if (!m) return '';
      const iso = m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
      if (!Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) throw Error('无效日期 ' + iso);
      return iso;
    };
    let added = 0, updated = 0, skipped = 0;
    const ok = await saveChange(draft => {
      for (const r of rows.slice(1)) {
        const name = (r[idx.name] || '').trim();
        const role = (r[idx.role] || '').trim();
        if (!name || !role) { skipped++; continue; }
        const trackRaw = idx.track >= 0 ? (r[idx.track] || '').trim() : '';
        const channelVal = idx.channel >= 0 ? (r[idx.channel] || '').trim() : '';
        const matches = draft.cases.filter(c => norm(c.name) === norm(name) && norm(c.role) === norm(role));
        const typeHint = trackRaw || channelVal;
        const track = /校/.test(typeHint) ? '校招' : /社招/.test(typeHint) ? '社招' :
          matches.length > 1 ? '' : matches[0]?.track || '社招';
        if (!track) { skipped++; continue; }
        const rawStage = idx.stage >= 0 ? (r[idx.stage] || '').trim() : '';
        const stage = normalizeHrisStage(rawStage);
        const phone = idx.phone >= 0 ? (r[idx.phone] || '').trim() : '';
        const expectedSalary = idx.expectedSalary >= 0 ? (r[idx.expectedSalary] || '').trim() : '';
        const interviewer = idx.interviewer >= 0 ? (r[idx.interviewer] || '').trim() : '';
        const asOf = parseIso(idx.asOf >= 0 ? r[idx.asOf] : '');
        const due = parseIso(idx.due >= 0 ? r[idx.due] : '');
        const next = idx.next >= 0 ? (r[idx.next] || '').trim() : '';
        const sourceSystem = idx.sourceSystem >= 0 ? (r[idx.sourceSystem] || '').trim() : '';
        const externalId = idx.externalId >= 0 ? (r[idx.externalId] || '').trim() : '';
        const stageRaw = idx.stageRaw >= 0 ? (r[idx.stageRaw] || '').trim() : '';
        const department = idx.department >= 0 ? (r[idx.department] || '').trim() : '';
        const city = idx.city >= 0 ? (r[idx.city] || '').trim() : '';
        const resumeUrl = idx.resumeUrl >= 0 ? (r[idx.resumeUrl] || '').trim() : '';
        const notes = [rawStage && rawStage !== stage ? '原系统阶段：' + rawStage : '', idx.notes >= 0 ? (r[idx.notes] || '').trim() : ''].filter(Boolean).join('｜');
        const existing = matches.find(c => c.track === track);
        if (existing && asOf && asOf < existing.asOf) { skipped++; continue; }
        const before = existing ? structuredClone(existing) : null;
        const row = existing || {id: 'case-' + crypto.randomUUID(), name, track, role, stage, asOf, sources: []};
        if (existing) {
          if (asOf) row.asOf = asOf;
          if (rawStage && (asOf || !row.stage)) row.stage = stage;
        }
        for (const [field, value] of Object.entries({phone, channel: channelVal, expectedSalary, interviewer, due, next, sourceSystem, externalId, stageRaw, department, city, resumeUrl})) {
          if (value && (asOf || !row[field])) row[field] = value;
        }
        const lines = new Set((row.notes || '').split('\n').filter(Boolean));
        for (const line of notes.split('\n')) if (line) lines.add(line);
        if (lines.size) row.notes = [...lines].join('\n');
        if (existing && JSON.stringify(before) === JSON.stringify(row)) { skipped++; continue; }
        row.localUpdatedAt = new Date().toISOString();
        row.localEvidence = hrisSourceLabels[sourceType] + ' 批量导入（' + file.name + '）';
        if (existing) updated++;
        else { draft.cases.push(row); added++; }
        draft.history.push({type: 'case', id: row.id, date: row.asOf || '', at: row.localUpdatedAt,
          summary: '导入候选人 · ' + name, before, after: structuredClone(row)});
      }
      if (!added && !updated) {
        notify('没有可更新的进展，跳过 ' + skipped + ' 行。请核对招聘类型和进展日期。');
        return false;
      }
    }, () => hrisSourceLabels[sourceType] + ' 导入（新增 ' + added + ' / 去重更新 ' + updated + '）', 'import', 'csv');
    if (ok) notify('已识别【' + hrisSourceLabels[sourceType] + '】：新增 ' + added + ' 人，去重更新 ' + updated + ' 人' + (skipped ? '，跳过 ' + skipped + ' 行' : ''));
  } catch (err) {
    notify('导入失败：' + (err.message || '请检查 CSV 格式（建议先下载模板）'));
  }
});

let pendingBackup = null;
document.querySelector('#upload').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 12e6) throw Error();
    const backup = JSON.parse(await file.text());
    if (backup.format !== STORE || !validState(backup.state)) throw Error();
    pendingBackup = migrateWorkspace(backup.state);
    openDialog(
      '恢复本地备份',
      '<p>备份中有 ' + pendingBackup.cases.length + ' 条候选人记录、' + pendingBackup.actions.length + ' 件跟进事项和 ' + pendingBackup.history.length + ' 条变更。恢复前会自动下载当前工作台的备份。</p>' +
      '<div class="form-actions"><button class="btn" data-cmd="close">取消</button><button class="btn primary" data-cmd="restore-confirm">备份当前数据并恢复</button></div>'
    );
  } catch {
    notify('文件无法恢复，请选择本工作台导出的 JSON 备份。');
  }
});

function startPersonal(state) {
  if (state.personal) return;
  const demo = packOf(state.activeIndustry);
  for (const group of ['roles', 'cases', 'actions']) {
    state[group] = state[group].filter(row => {
      const original = demo[group].find(r => r.id === row.id);
      return !original || JSON.stringify(row) !== JSON.stringify(original) ||
        (row.key && state.history.some(h => h.type === 'check' && h.id === row.key));
    });
  }
  for (const key of Object.keys(state.checks)) {
    if (!state.roles.some(r => r.key === key) ||
        JSON.stringify(state.checks[key]) === JSON.stringify(demo.initialChecks?.[key])) delete state.checks[key];
  }
  state.personal = true;
  state.cleanSlate = true;
}

function openWorkspaceSettings() {
  const ws = currentWorkspace();
  const options = packOf(ds.activeIndustry).roles.filter(r => r.key);
  const fields = options.map((preset, i) => {
    const current = ds.personal && ds.roles.find(r => r.key === preset.key);
    return '<label class="field"><span>' + esc(preset.track) + ' · 岗位名称</span><input name="title' + i +
      '" maxlength="50" value="' + esc(current?.title || preset.shortLabel || preset.title) + '"></label>' +
      '<label class="field"><span>目标人数</span><input type="number" min="0" max="9999" name="target' + i +
      '" placeholder="留空不添加" value="' + esc(current?.target ?? '') + '"></label>';
  }).join('');
  openDialog(
    '我的工作台与入职目标',
    '<p class="muted compact">保存后进入个人模式，移除未改动的示例，保留已编辑、新增及导入的记录。目标与实绩分别核对。</p>' +
    '<form id="ws-settings-form" class="blockgap"><div class="form-grid">' +
    '<label class="field"><span>公司 / 团队名称</span><input name="org" required maxlength="30" value="' + esc(ws.org || '') + '"></label>' +
    '<label class="field"><span>你的姓名 / 昵称</span><input name="ownerName" required maxlength="20" value="' + esc(ws.ownerName || '') + '"></label>' +
    '<label class="field"><span>角色头衔</span><input name="ownerRole" maxlength="24" value="' + esc(ws.ownerRole || '招聘 BP') + '"></label>' +
    '<label class="field"><span>工作台副标题</span><input name="subtitle" maxlength="60" value="' + esc(ds.personal || ws.subtitle !== packOf(ds.activeIndustry).workspace.subtitle ? ws.subtitle : '') + '"></label>' +
    '<label class="field"><span>招聘周期开始日</span><input name="periodStart" type="date" required value="' + esc(ws.period?.start || '2026-11-01') + '"></label>' +
    '<label class="field"><span>招聘周期结束日</span><input name="periodEnd" type="date" required value="' + esc(ws.period?.end || '2026-12-31') + '"></label>' +
    '<label class="field wide"><span>业务核对日 · 用于跟进提醒和周报，清空后跟随上海日期</span><input name="businessDate" type="date" value="' + esc(ds.customWorkspace?.businessDate || '') + '"></label>' +
    fields +
    '</div><div class="form-actions"><button type="button" class="btn" data-cmd="close">取消</button><button type="submit" class="btn primary">保存工作台设置</button></div></form>'
  );
  const form = document.querySelector('#ws-settings-form');
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const fd = new FormData(form);
    const start = String(fd.get('periodStart') || '');
    const end = String(fd.get('periodEnd') || '');
    if (start && end && start > end) { notify('周期开始日不能晚于结束日'); return; }
    const next = {
      org: String(fd.get('org') || '').trim(),
      ownerName: String(fd.get('ownerName') || '').trim(),
      ownerRole: String(fd.get('ownerRole') || '').trim(),
      subtitle: String(fd.get('subtitle') || '').trim(),
      businessDate: String(fd.get('businessDate') || ''),
      periodStart: start,
      periodEnd: end
    };
    reportWeek = '';
    await saveChange(draft => {
      startPersonal(draft);
      draft.customWorkspace = next;
      options.forEach((preset, i) => {
        const target = fd.get('target' + i);
        const current = draft.roles.find(r => r.key === preset.key);
        if (current) current.owner = next.ownerName;
        if (target === '') return;
        const title = String(fd.get('title' + i)).trim() || preset.title;
        const row = current || {id: 'role-' + crypto.randomUUID(), key: preset.key, track: preset.track,
          status: '需求待核对', scope: preset.scope, sources: [], asOf: businessDay(draft)};
        Object.assign(row, {owner: next.ownerName, title, shortLabel: title, target: Number(target)});
        if (!current) draft.roles.push(row);
      });
    }, '更新工作台品牌与招聘周期设置', 'settings', 'workspace');
  });
}

const navIcons = {
  home: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  lifecycle: '<svg viewBox="0 0 24 24"><path d="M12 3l2.2 5.3L20 10l-5.8 1.7L12 17l-2.2-5.3L4 10l5.8-1.7z"/><path d="M19 16l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z"/></svg>',
  roles: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/></svg>',
  cases: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  actions: '<svg viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  interviews: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/></svg>',
  business: '<svg viewBox="0 0 24 24"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  report: '<svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>',
  sources: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>'
};

const navPages = [
  ['home', '工作总览', navIcons.home],
  ['lifecycle', '全流程招聘', navIcons.lifecycle],
  ['roles', '岗位需求', navIcons.roles],
  ['cases', '候选人跟进', navIcons.cases],
  ['actions', '跟进事项', navIcons.actions],
  ['interviews', '面试分析', navIcons.interviews],
  ['business', '业务与面试', navIcons.business],
  ['report', '周报与对账', navIcons.report],
  ['sources', '资料与备份', navIcons.sources]
];

let page = 'home';
const filters = {
  roles: {tab: '全部', q: ''},
  cases: {tab: '全部', q: '', stage: '全部阶段', mode: 'table', sla: ''},
  actions: {tab: '待办', q: ''},
  business: {tab: '全部', q: ''},
  sources: {q: ''}
};

function goals() {
  const pack = activePack();
  const order = Array.isArray(pack.workspace?.goalOrder) ? pack.workspace.goalOrder : [];
  return ds.roles
    .filter(x => x.key && (ds.personal || pack.roles.some(s => s.id === x.id && s.key === x.key)))
    .sort((a, b) => {
      const ia = order.indexOf(a.key);
      const ib = order.indexOf(b.key);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
}

function goalLabel(role) { return role.shortLabel || role.title; }
function command(cmd, id, label, cls = 'btn') { return '<button class="' + cls + '" data-cmd="' + esc(cmd) + '" data-id="' + esc(id) + '">' + esc(label) + '</button>'; }
function chip(text, color = '') { return '<span class="chip ' + color + '">' + esc(text || '待核实') + '</span>'; }
function head(title, sub, button = '') { return '<header class="page-head"><div><h1>' + esc(title) + '</h1><p>' + esc(sub) + '</p></div><div class="hgap">' + button + '</div></header>'; }
function pane(title, extra, body) { return '<section class="panel"><div class="panel-head"><h2>' + esc(title) + '</h2>' + extra + '</div>' + body + '</section>'; }
function isDone(action) { return ['已完成', '已闭环', '完成', '已核销'].includes(action.status); }
function emptyRow(n, msg) { return '<tr><td class="empty" colspan="' + n + '">' + esc(msg) + '</td></tr>'; }
function table(headers, rows) { return '<div class="table-wrap"><table><thead><tr>' + headers.map(s => '<th>' + esc(s) + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>'; }
function tabs(items, value) { return '<div class="tabs">' + items.map(t => '<button class="tab ' + (value === t ? 'selected' : '') + '" aria-pressed="' + (value === t) + '" data-cmd="tab" data-id="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>'; }
function searchBox(ph, q) { return '<label class="search"><input data-search aria-label="' + esc(ph) + '" placeholder="' + esc(ph) + '" type="search" value="' + esc(q) + '"></label>'; }
function searchable(query, ...parts) {
  const s = parts.filter(Boolean).join(' ').toLocaleLowerCase();
  return query.trim().toLocaleLowerCase().split(/\s+/).every(p => s.includes(p));
}

function actionRow(a) {
  const done = isDone(a);
  return '<div class="list-row"><button class="check-box ' + (done ? 'yes' : '') + '" data-cmd="action-toggle" data-id="' + esc(a.id) + '" aria-label="' + esc((done ? '重新打开' : '完成') + '：' + a.title) + '">' + (done ? '✓' : '') + '</button>' +
    '<button class="copy" data-cmd="action-detail" data-id="' + esc(a.id) + '"><strong>' + esc(a.title) + '</strong><span class="meta">' + esc(a.role || '招聘跟进') + '　' + esc(a.due ? '截至 ' + a.due : a.status || '待跟进') + '</span></button></div>';
}

function actionOrder(actions) {
  return actions.slice().sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || ((a.due || '9999').localeCompare(b.due || '9999')));
}

function dueLabel(date) {
  if (!date) return '';
  const now = day();
  if (date < now) return '跟进日已过 · ' + date;
  return date === now ? '今天跟进' : '计划 ' + date;
}

function openCase(c) {
  return !/未通过|淘汰|已退出|已入职|已关闭|已放弃|放弃入职/.test(c.stage || '');
}

function caseSlaFlag(c) {
  if (!openCase(c)) return null;
  const now = day();
  const age = daysBetween(c.asOf, now);
  if (/待反馈/.test(c.stage || '') && age >= 2) return {level: 'red', label: '反馈超48h'};
  if (/终面通过|录用审批中|Offer 已发/.test(c.stage || '')) return {level: 'red', label: '高危防鸽'};
  if (c.due && c.due < now) return {level: 'gold', label: '跟进逾期'};
  return null;
}

function slaSummary() {
  const now = day();
  const pendingFb = ds.cases.filter(c => openCase(c) && /待反馈/.test(c.stage || '') && daysBetween(c.asOf, now) >= 2);
  const offerRisk = ds.cases.filter(c => openCase(c) && /终面通过|录用审批中|Offer 已发/.test(c.stage || ''));
  const overdue = ds.cases.filter(c => openCase(c) && c.due && c.due < now).length +
    ds.actions.filter(a => !isDone(a) && a.due && a.due < now).length;
  return {pendingFb, offerRisk, overdue};
}

function dueCases() {
  return ds.cases.filter(c => c.due && openCase(c)).sort((a, b) => a.due.localeCompare(b.due));
}

function followUpQueue(actions) {
  const items = [...actions.map(row => ({row, type: 'action'})), ...dueCases().map(row => ({row, type: 'case'}))];
  return items.sort((a, b) => (a.row.due || '9999').localeCompare(b.row.due || '9999'));
}

function followUpItem(item) {
  if (item.type === 'action') return actionRow(item.row);
  const c = item.row;
  return '<div class="list-row"><i class="dot" style="margin:8px 4px"></i><button class="copy" data-cmd="case-detail" data-id="' + esc(c.id) + '"><strong>' + esc(c.name) + ' · ' + esc(c.next || '联系候选人') + '</strong><span class="meta">' + esc(dueLabel(c.due)) + '　' + esc(c.role) + '</span></button></div>';
}

function funnelSnapshot() {
  const total = ds.cases.length;
  const count = re => ds.cases.filter(c => re.test(c.stage || '')).length;
  const interviewing = count(/一面|复试|二面|终面|录用|Offer|已入职/);
  const advanced = count(/复试|二面|终面|录用|Offer|已入职/);
  const offered = count(/录用审批|Offer|已入职/);
  const hired = count(/已入职|Offer 已签回/);
  const pct = (a, b) => b ? Math.round((a / b) * 100) + '%' : '—';
  let tip = '流程健康：继续保持 24h 内面试反馈与高潜候选人跟进节奏。';
  if (offered > 0 && hired / offered < 0.5) tip = '瓶颈预警：审批/Offer → 签回转化偏低，建议立即加速审批流并用「谈薪与防鸽」话术保温。';
  else if (advanced > 0 && offered / advanced < 0.35) tip = '瓶颈预警：复试/终面 → Offer 转化偏低，建议与用人经理做 20 分钟简历与面试标准校准。';
  else if (total < 5) tip = '漏斗提示：当前在库候选人偏少，建议用「全流程招聘 → 渠道寻访」拓宽布尔搜索池。';
  return {
    tip,
    steps: [
      {label: '在库候选人', num: total, sub: '全流程样本'},
      {label: '进入面试', num: interviewing, sub: '占比 ' + pct(interviewing, total)},
      {label: '推进至复/终面', num: advanced, sub: '面推比 ' + pct(advanced, interviewing)},
      {label: '审批 / Offer', num: offered, sub: '转化 ' + pct(offered, advanced)},
      {label: '签回 / 已入职', num: hired, sub: '闭环 ' + pct(hired, offered)}
    ]
  };
}

function homeView() {
  const pack = activePack();
  const ws = currentWorkspace();
  const g = goals();
  const total = g.reduce((s, r) => s + r.target, 0);
  const staff = g.map(r => ds.checks[r.key]?.hired);
  const complete = g.length > 0 && staff.every(n => Number.isInteger(n));
  const hiredSum = staff.reduce((s, x) => s + (Number.isInteger(x) ? x : 0), 0);
  const waiting = actionOrder(ds.actions.filter(a => !isDone(a)));
  const queue = followUpQueue(waiting);
  const periodLabel = ws.period?.label || '当前周期';
  const sla = slaSummary();
  const fn = funnelSnapshot();

  const hero = !g.length ? '<section class="panel split-line"><h2>尚未设置周期入职目标</h2>' +
    command('workspace-settings', '', '设置岗位与目标人数', 'btn primary') + '</section>' : '<section class="hero" aria-label="周期入职目标"><div class="hero-left">' +
    '<div class="hero-top">' + esc(ws.period?.title || '周期入职目标') + ' <span class="period">' + esc(periodLabel) + '</span></div>' +
    '<div class="hero-num"><strong>' + total + '</strong><span>人</span></div>' +
    '<div class="hero-meta">' + (complete ? '已核对到岗合计 ' + hiredSum + ' 人' : staff.some(Number.isInteger) ? '已核对到岗 ' + hiredSum + ' 人 · 部分岗位待补核对' : '入职实绩待核') + '　' + command('nav', 'report', '查看对账', 'link-btn') + '</div></div>' +
    '<div class="hero-chart"><div class="chart-h">岗位目标分布 <small>每格 1 人</small></div>' +
    '<div class="segments" aria-hidden="true">' + g.map((r, i) => ('<i class="palette' + (i % 5) + '"></i>').repeat(r.target)).join('') + '</div>' +
    '<div class="legend">' + g.map((r, i) => '<button data-cmd="role-detail" data-id="' + esc(r.id) + '"><i class="swatch palette' + (i % 5) + '"></i>' + esc(goalLabel(r)) + ' ' + r.target + ' 人</button>').join('') + '</div></div></section>';

  const slaStrip = '<section class="sla-strip" aria-label="今日招聘 SLA 风险预警">' +
    '<button class="sla-card ' + (sla.offerRisk.length ? 'crit' : '') + '" data-cmd="cases-sla" data-id="offerRisk"><div><strong>' + sla.offerRisk.length + ' 人</strong><small>终面通过 / 审批 / 待签 Offer（点击筛出）</small></div>' + chip(sla.offerRisk.length ? '优先盯紧' : '平稳', sla.offerRisk.length ? 'red' : 'green') + '</button>' +
    '<button class="sla-card ' + (sla.pendingFb.length ? 'crit' : '') + '" data-cmd="cases-sla" data-id="pendingFb"><div><strong>' + sla.pendingFb.length + ' 人</strong><small>面试反馈滞留超过 48 小时（点击筛出）</small></div>' + chip(sla.pendingFb.length ? '立即催收' : '达标', sla.pendingFb.length ? 'red' : 'green') + '</button>' +
    '<button class="sla-card ' + (sla.overdue ? 'warn' : '') + '" data-cmd="nav" data-id="actions"><div><strong>' + sla.overdue + ' 项</strong><small>已过计划跟进日的候选人或事项</small></div>' + chip(sla.overdue ? '待清理' : '清零', sla.overdue ? 'gold' : 'green') + '</button>' +
    '</section>';

  const funnel = '<section class="panel stack"><div class="panel-head"><h2>实时招聘漏斗与瓶颈诊断</h2>' + command('nav', 'lifecycle', '打开全流程招聘引擎 →', 'link-btn') + '</div><div class="funnel-bar">' +
    fn.steps.map(s => '<div class="funnel-step"><small>' + esc(s.label) + '</small><strong>' + s.num + '</strong><span>' + esc(s.sub) + '</span></div>').join('') +
    '</div><p class="info-line" style="margin:12px 0 0">' + esc(fn.tip) + '</p></section>';

  const highlights = Array.isArray(ws.highlights) ? ws.highlights : [];
  const changes = highlights.map(item =>
    '<button class="timeline-row" data-cmd="source-detail" data-id="' + esc(item.sourceId || '') + '"><time>' + esc(item.date) + '</time><span><strong>' + esc(item.title) + '</strong><small>' + esc(item.note) + '</small></span></button>'
  ).join('') || '<p class="empty">暂无业务动态记录</p>';

  const stats = '<section class="panel stack"><div class="panel-head"><h2>阶段招聘复盘</h2><span class="meta">按各期复盘口径统计</span></div><div class="history-stats">' +
    (pack.stats || []).map(s => '<div><span class="meta">' + esc(s.period) + '</span><div><strong>' + esc(s.value) + '</strong> ' + esc(s.unit) + ' · ' + esc(s.title) + '</div><p>' + esc(s.detail) + '</p>' +
      (s.sources?.[0] ? command('source-detail', s.sources[0], '复盘依据', 'link-btn') : '') + '</div>').join('') + '</div></section>';

  const isCleanFresh = !ds.personal;
  const welcomeBanner = isCleanFresh
    ? '<section class="info-line split-line" style="margin:0 0 14px"><div><strong>示例模式</strong> 当前可能包含示例数据。你可以直接点击右侧开启属于你的真实招聘台账，所有修改自动记忆在本机，支持绑定本地文件或打包下载专属离线版。</div><div class="hgap">' +
      command('start-clean-open', '', '✨ 清空示例，开启我的工作台', 'btn primary sm') +
      command('sync-bind-save', '', '💾 绑定本地同步文件', 'btn sm') +
      command('export-html', '', '⬇ 下载专属离线版', 'btn sm') +
      '</div></section>'
    : '';

  const subTitle = (ws.subtitle || '全流程招聘跟进与交付工作台') + '　/　业务核对日 ' + day();
  return head(ws.productName || 'HireKit', subTitle, command('nav', 'lifecycle', '✦ 进入全流程招聘引擎', 'btn primary')) +
    welcomeBanner +
    hero + slaStrip + funnel +
    '<div class="overview-grid">' +
      pane('优先跟进', command('nav', 'actions', '全部 ' + queue.length + ' 件', 'link-btn'), queue.slice(0, 4).map(followUpItem).join('') || '<p class="empty">当前事项均已完成</p>') +
      pane('最近业务变化', command('nav', 'roles', '查看岗位', 'link-btn'), changes) +
    '</div>' +
    '<section class="panel stack"><div class="panel-head"><h2>个人岗位交付</h2><span class="meta">截至各岗位最近一次对账</span></div>' +
    table(['岗位', '周期目标', 'Offer 已发', 'Offer 签回', '实际入职', '入职缺口'], g.map(r => {
      const c = ds.checks[r.key] || {};
      return '<tr><td>' + command('role-detail', r.id, goalLabel(r), 'table-link') + '</td><td class="num">' + r.target + '</td>' +
        ['issued', 'signed', 'hired'].map(k => '<td>' + esc(c[k] ?? '待核') + '</td>').join('') +
        '<td>' + esc(c.hired == null ? '待核' : Math.max(0, r.target - c.hired)) + '</td></tr>';
    }).join('')) + '</section>' + stats;
}
