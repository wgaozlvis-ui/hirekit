function rolesView() {
  const f = filters.roles;
  const records = ds.roles.filter(r =>
    (f.tab === '全部' || f.tab === r.scope) &&
    searchable(f.q, r.title, r.owner, r.track, r.focus, r.priority, r.status)
  );
  const rows = records.map(r =>
    '<tr><td>' + command('role-detail', r.id, r.title, 'table-link') + '<div class="meta">' + esc(r.track) + ' · ' + esc(r.scope) + '</div></td>' +
    '<td>' + chip(r.status, r.status?.includes('暂缓') ? 'gold' : 'green') + '</td>' +
    '<td>' + esc(r.priority || '待核') + '</td>' +
    '<td>' + esc(r.owner || '待确认') + '</td>' +
    '<td>' + esc(r.key ? r.target + ' 人目标' : r.hc != null ? r.hc + ' 个名额' : '待核') + '</td>' +
    '<td>' + esc(r.asOf || '—') + '</td></tr>'
  ).join('');
  return head('岗位需求', '按个人目标、部门名额和评审储备统一管理招聘岗位。', command('job-catalog-open', '', '▦ 岗位信息数据库', 'btn') + command('nav', 'lifecycle', '✦ 从需求发掘建岗', 'btn') + command('role-new', '', '＋ 新增岗位', 'btn primary')) +
    '<section class="panel"><div class="toolbar">' +
    tabs(['全部', ...new Set(ds.roles.map(r => r.scope).filter(Boolean))], f.tab) +
    searchBox('搜索岗位、负责人或模块', f.q) +
    '</div>' + table(['岗位与范围', '需求状态', '推进顺序', '负责人', '人数口径', '记录日期'], rows || emptyRow(6, '没有匹配的岗位')) + '</section>';
}

const kanbanLanes = [
  {id: 'screen', title: '① 筛选与邀约', match: s => /^(待筛选|邀约中|暂缓)$/.test(s), nextStage: '待一面', nextLabel: '推一面 →'},
  {id: 'first', title: '② 初试推进', match: s => /^(待一面|一面待反馈|一面通过)$/.test(s), nextStage: '复试已排期', nextLabel: '推复试 →'},
  {id: 'final', title: '③ 复试与终面', match: s => /^(复试已排期|复试待反馈|二面通过|待终面|终面待反馈|终面通过)$/.test(s), nextStage: '录用审批中', nextLabel: '推审批 →'},
  {id: 'offer', title: '④ 审批与 Offer', match: s => /^(录用审批中|Offer 已发|Offer 已签回)$/.test(s), nextStage: '已入职', nextLabel: '标入职 ✓'},
  {id: 'closed', title: '⑤ 已入职 / 结束', match: s => /^(已入职|终面未通过|已淘汰|已退出)$/.test(s), nextStage: '', nextLabel: ''}
];

function laneOf(stage) {
  return kanbanLanes.find(l => l.match(stage || '')) || kanbanLanes[0];
}

function casesKanban(records) {
  return '<div class="kanban">' + kanbanLanes.map(lane => {
    const items = records.filter(c => laneOf(c.stage).id === lane.id);
    const cards = items.map(c => {
      const sla = caseSlaFlag(c);
      const adv = lane.nextStage ? command('case-advance', c.id + '|' + lane.nextStage, lane.nextLabel, 'btn sm') : '';
      return '<article class="kb-card"><div class="kb-top">' +
        '<div>' + command('case-detail', c.id, c.name, 'table-link') + '<div class="meta">' + esc(c.role) + ' · ' + esc(c.track) + '</div></div>' +
        (sla ? chip(sla.label, sla.level) : '') + '</div>' +
        '<div>' + chip(c.stage, /未通过|淘汰|关闭|放弃/.test(c.stage) ? '' : /待|排期/.test(c.stage) ? 'gold' : 'green') + '</div>' +
        (c.next ? '<div class="kb-next">' + esc(c.next) + '</div>' : '') +
        '<div class="kb-foot"><span class="meta">' + esc(c.due ? '跟进 ' + c.due : '核于 ' + (c.asOf || '—')) + '</span>' + adv + '</div></article>';
    }).join('');
    return '<div class="kb-col"><div class="kb-head"><span>' + esc(lane.title) + '</span><span class="count">' + items.length + '</span></div>' +
      (cards || '<p class="empty" style="padding:18px 6px;font-size:12px">暂无候选人</p>') + '</div>';
  }).join('') + '</div>';
}

function casesView() {
  const f = filters.cases;
  const slaSet = f.sla ? new Set((slaSummary()[f.sla] || []).map(x => x.id)) : null;
  const stages = [...new Set(ds.cases.map(r => r.stage).filter(Boolean))].sort();
  const records = ds.cases.filter(r =>
    (!slaSet || slaSet.has(r.id)) &&
    (f.tab === '全部' || r.track === f.tab) &&
    (f.stage === '全部阶段' || r.stage === f.stage) &&
    searchable(f.q, r.name, r.role, r.stage, r.next, r.notes, r.phone, r.channel, r.interviewer, r.sourceSystem, r.externalId, r.department, r.city)
  ).sort((a, b) => Number(openCase(b)) - Number(openCase(a)) || (a.due || '9999').localeCompare(b.due || '9999') || (b.asOf || '').localeCompare(a.asOf || ''));

  const modeTabs = '<div class="tabs">' +
    '<button class="tab ' + (f.mode === 'table' ? 'selected' : '') + '" data-cmd="case-mode" data-id="table">表格视图</button>' +
    '<button class="tab ' + (f.mode === 'kanban' ? 'selected' : '') + '" data-cmd="case-mode" data-id="kanban">看板视图（Kanban）</button>' +
    '</div>';

  const slaBanner = f.sla
    ? '<div class="hgap" style="margin-bottom:10px">' +
      chip(f.sla === 'offerRisk' ? '预警筛选：高意向 / 谈薪超时未推进' : '预警筛选：面试后待收反馈 (>3天)', f.sla === 'offerRisk' ? 'red' : 'gold') +
      command('cases-sla-clear', '', '清除预警筛选', 'btn sm') +
      '</div>'
    : '';

  const body = f.mode === 'kanban'
    ? casesKanban(records)
    : table(['候选人', '应聘岗位', '最近阶段与预警', '下一步', '跟进日', '进展日期'], records.map(r => {
      const sla = caseSlaFlag(r);
      const subMeta = [r.sourceSystem === 'feishu-hire' ? '飞书招聘' : r.channel, r.phone, r.interviewer ? '面试官:' + r.interviewer : ''].filter(Boolean).join(' · ');
      return '<tr><td>' + command('case-detail', r.id, r.name, 'table-link') + (subMeta ? '<div class="meta">' + esc(subMeta) + '</div>' : '') + '</td>' +
        '<td>' + esc(r.role) + '<div class="meta">' + esc(r.track) + '</div></td>' +
        '<td><div class="hgap">' + chip(r.stage, /未通过|淘汰|关闭|放弃/.test(r.stage) ? '' : /待|排期/.test(r.stage) ? 'gold' : 'green') + (sla ? chip(sla.label, sla.level) : '') + '</div></td>' +
        '<td>' + esc(r.next || '待补') + '</td>' +
        '<td>' + esc(r.due || '—') + '</td>' +
        '<td>' + esc(r.asOf || '待核') + '</td></tr>';
    }).join('') || emptyRow(6, '没有匹配的候选人'));

  return head(
    '候选人跟进',
    '支持表格/看板双视图、SLA 超时红灯预警、CSV 批量导入去重与 Excel 一键导出。',
    command('csv-template', '', 'CSV 模板') +
    command('csv-import', '', '批量导入 CSV') +
    command('csv-export', '', '导出 Excel(CSV)') +
    command('case-new', '', '＋ 新增候选人', 'btn primary')
  ) +
    '<section class="panel"><div class="toolbar">' +
    modeTabs +
    tabs(['全部', '校招', '社招'], f.tab) +
    '<select id="stage-filter" aria-label="筛选阶段">' + ['全部阶段', ...stages].map(v => '<option ' + (f.stage === v ? 'selected' : '') + '>' + esc(v) + '</option>').join('') + '</select>' +
    searchBox('搜索姓名、岗位、渠道或面试官', f.q) +
    '</div>' + slaBanner + '<div class="split-line" style="margin-bottom:10px"><p class="meta">匹配 ' + records.length + ' 人 / 工作台共 ' + ds.cases.length + ' 人</p>' + command('scope', '', '收录范围', 'link-btn') + '</div>' +
    body + '</section>';
}

function actionsView() {
  const f = filters.actions;
  const records = actionOrder(ds.actions.filter(a =>
    (f.tab === '全部' || (f.tab === '已完成') === isDone(a)) &&
    searchable(f.q, a.title, a.role, a.reason)
  ));
  const dated = f.tab === '已完成' ? [] : dueCases().filter(c => searchable(f.q, c.name, c.role, c.next));
  return head('跟进事项', '设定跟进日，完成后强制留痕结果与依据。', command('action-new', '', '＋ 记跟进', 'btn primary')) +
    '<section class="panel"><div class="toolbar">' +
    tabs(['待办', '已完成', '全部'], f.tab) +
    searchBox('搜索事项或岗位', f.q) +
    '</div>' + records.map(actionRow).join('') + (records.length ? '' : '<p class="empty">当前筛选下没有事项</p>') + '</section>' +
    (dated.length ? '<section class="panel stack"><h2>已设日期的候选人跟进</h2>' + dated.map(row => followUpItem({type: 'case', row})).join('') + '</section>' : '');
}

function businessView() {
  const pack = activePack();
  const f = filters.business;
  const list = (pack.business || []).filter(b => searchable(f.q, b.title, b.context, b.focus, ...b.roles));
  return head('业务与面试', '从真实业务场景出发，沉淀需求澄清要点与高区分度面试追问。') +
    '<div class="toolbar"><p class="meta">业务材料核对至 ' + esc(pack.asOf) + '</p>' + searchBox('搜索业务、岗位或关键词', f.q) + '</div>' +
    '<div class="cards">' + list.map(b =>
      '<article class="panel biz-card"><div>' + chip(b.roles.join(' / ')) + '</div><h2>' + esc(b.title) + '</h2><p>' + esc(b.context) + '</p>' +
      command('biz-detail', b.id, '查看澄清要点与面试题', 'link-btn') + '</article>'
    ).join('') + (list.length ? '' : '<div class="empty">没有匹配的业务场景</div>') + '</div>';
}

function showBiz(id) {
  const b = (activePack().business || []).find(b => b.id === id);
  if (!b) return;
  openDialog(
    b.title,
    chip(b.roles.join(' / '), 'green') +
    '<dl class="detail-grid"><dt>业务依据</dt><dd>' + esc(b.context) + '</dd><dt>对齐用人方</dt><dd>' + esc(b.focus) + '</dd><dt>建议面试题</dt><dd>' + esc(b.question) + '</dd></dl>' +
    srcLinks(b.sources)
  );
}

function uniqueSources() {
  const out = new Map();
  for (const s of activePack().sources || []) {
    let key = s.id;
    if (s.url) {
      try {
        const u = new URL(s.url);
        u.hash = '';
        key = u.href;
      } catch {
        key = s.url;
      }
    }
    if (!out.has(key)) out.set(key, s);
  }
  return Array.from(out.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function sourcesView() {
  const pack = activePack();
  const f = filters.sources;
  const rows = uniqueSources().filter(s => searchable(f.q, s.title, s.date));
  const industries = seed.presets?.industries || [];
  return head('资料与备份', '自定义工作台品牌周期、切换 6 大行业示例库、导入导出备份与管理关联文档。', command('workspace-settings', '', '⚙ 自定义公司与周期', 'btn primary')) +
    '<section class="panel"><div class="panel-head"><h2>一键切换 6 大行业示例工作台</h2><span class="meta">当前：' + esc((industries.find(i => i.id === (ds.activeIndustry || 'tech-ai')) || {}).name || '互联网 / AI 产研') + '</span></div>' +
    '<p class="muted compact" style="margin-bottom:12px">选择不同行业后，岗位需求、候选人案例、业务面试题与周期对账会一键切换为该行业的完整示例（切换前建议先导出当前备份）。</p>' +
    '<div class="ind-grid">' + industries.map(ind =>
      '<button class="ind-card ' + ((ds.activeIndustry || 'tech-ai') === ind.id ? 'active' : '') + '" data-cmd="workspace-industry" data-id="' + esc(ind.id) + '"><strong>' + esc(ind.name) + '</strong><small>' + esc(ind.tagline) + '</small></button>'
    ).join('') + '</div></section>' +
    feishuIntegrationPanel() + aiIntegrationPanel() +
    '<section class="panel stack"><div class="split-line"><div><h2>☁ 云端跨设备同步（GitHub 私有 Gist · 免费零服务器）</h2><p class="muted compact">填一次 GitHub Token（仅需勾选 <code>gist</code> 权限），即可在公司电脑、家用电脑与桌面 App 间自动同步全部数据（私有加密传输，不经过第三方服务器）。</p></div>' +
    '<div class="hgap">' + command('cloud-sync-open', '', getCloudConfig().gistId ? '☁ 云同步已配置' : '☁ 配置云端同步', 'btn primary') + command('cloud-push-now', '', '↑ 上传到云端') + command('cloud-pull-now', '', '↓ 从云端拉取') + '</div></div></section>' +
    '<section class="panel stack"><div class="split-line"><div><h2>跨电脑同步与专属离线版</h2><p class="muted compact">不想用 GitHub？也可以<strong>① 绑定本机/网盘 JSON 文件</strong>实现每次修改自动落盘；或<strong>② 打包下载专属 .html</strong>。</p></div>' +
    '<div class="hgap">' + command('sync-bind-save', '', linkedFileName ? '已绑定：' + linkedFileName : '💾 绑定本地同步文件', 'btn primary') + command('sync-bind-open', '', '📂 从本地文件载入并同步') + command('export-html', '', '⬇ 打包下载专属离线版 (.html)') + '</div></div></section>' +
    '<section class="panel stack"><div class="split-line"><div><h2>工作台备份与重置</h2><p class="muted compact">所有编辑实时保存在当前浏览器 localStorage，刷新不会丢失。更换设备或清理缓存前建议先导出备份。</p></div>' +
    '<div class="hgap">' + command('export', '', '导出 JSON 备份', 'btn') + command('import', '', '恢复 JSON 备份') + command('csv-export', '', '导出候选人 CSV') + command('start-clean-open', '', '✨ 清空示例从零开始') + command('reset-open', '', '重置当前行业示例', 'btn danger') + '</div></div></section>' +
    '<section class="panel stack"><div class="toolbar"><h2>关联资料索引</h2>' + searchBox('搜索文档名称或日期', f.q) + '</div>' +
    '<div class="meta">支持接入飞书、Notion、钉钉、Confluence 或本地知识库链接，当前核对至 ' + esc(pack.asOf) + '。</div>' +
    rows.map(s =>
      '<div class="src-line">' +
      (s.url
        ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>'
        : '<span class="src-title">' + esc(s.title) + '</span>') +
      '<small>' + esc(s.date || '—') + '</small></div>'
    ).join('') + (rows.length ? '' : '<p class="empty">没有匹配的资料</p>') + '</section>';
}

function sourceDetail(id) {
  const s = (activePack().sources || []).find(s => s.id === id);
  if (!s) return;
  openDialog(
    s.title,
    '<p class="muted compact">来源日期 ' + esc(s.date || '待补充') + '</p>' +
    (s.note ? '<p class="blockgap">' + esc(s.note) + '</p>' : '') +
    '<div class="blockgap">' + srcLinks([id]) + '</div>'
  );
}

function render() {
  syncChrome();
  const info = navPages.find(n => n[0] === page) || navPages[0];
  document.querySelector('#crumb').textContent = info[1];
  document.querySelector('#nav').innerHTML = navPages.map(([p, title, icon], i) =>
    (i === 2 || i === 6 ? '<div class="nav-break" role="presentation"></div>' : '') +
    '<button class="nav-btn ' + (p === page ? 'active' : '') + '" data-cmd="nav" data-id="' + p + '" ' + (p === page ? 'aria-current="page"' : '') + '><span class="ico" aria-hidden="true">' + icon + '</span>' + title + '</button>'
  ).join('');
  const views = {
    home: homeView,
    lifecycle: lifecycleView,
    roles: rolesView,
    cases: casesView,
    actions: actionsView,
    interviews: interviewView,
    business: businessView,
    report: reportView,
    sources: sourcesView
  };
  document.querySelector('#view').innerHTML = (storageError ? '<p class="note">' + esc(storageError) + '</p>' : '') + views[page]();
  const aiTopBtn = document.querySelector('#ai-top-btn');
  if (aiTopBtn && typeof aiStatusLabel === 'function') aiTopBtn.textContent = aiStatusLabel();
}

function navigate(id, writeHash = true) {
  if (!navPages.some(n => n[0] === id)) id = 'home';
  if (id !== 'lifecycle') temporaryTool = null;
  page = id;
  if (writeHash && location.hash !== '#' + id) history.pushState(null, '', '#' + id);
  closeDialog();
  render();
  window.scrollTo(0, 0);
}

document.addEventListener('input', ev => {
  if (lifecycleInput(ev)) return;
  if (ev.target.id === 'interview-search') {
    interviewQuery = ev.target.value;
    render();
    const input = document.querySelector('#interview-search');
    input?.focus();
    input?.setSelectionRange(interviewQuery.length, interviewQuery.length);
    return;
  }
  if (!ev.target.matches('[data-search]') || ev.isComposing) return;
  const pos = ev.target.selectionStart, val = ev.target.value;
  filters[page].q = val;
  render();
  const input = document.querySelector('[data-search]');
  input.focus();
  input.setSelectionRange(pos, pos);
});

document.addEventListener('compositionend', ev => {
  if (ev.target.matches('[data-search]')) ev.target.dispatchEvent(new Event('input', {bubbles: true}));
});

document.addEventListener('change', ev => {
  if (lifecycleChange(ev)) return;
  if (ev.target.id === 'stage-filter') {
    filters.cases.stage = ev.target.value;
    render();
  }
});

document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-cmd]');
  if (!b) return;
  const cmd = b.dataset.cmd, id = b.dataset.id;
  if (recordEvent(cmd, id) || reportEvent(cmd, id) || lifecycleEvent(cmd, id) || interviewEvent(cmd, id) || feishuEvent(cmd)) return;
  switch (cmd) {
    case 'nav': navigate(id); break;
    case 'close': closeDialog(); break;
    case 'ai-setup': openAiSetupDialog(id || 'api'); break;
    case 'job-catalog-open': openJobCatalogDialog(); break;
    case 'job-catalog-use': useJobCatalogRole(id); break;
    case 'tab': filters[page].tab = id; render(); break;
    case 'case-mode': filters.cases.mode = id; render(); break;
    case 'cases-sla':
      filters.cases.sla = id;
      filters.cases.tab = '全部';
      filters.cases.stage = '全部阶段';
      navigate('cases');
      break;
    case 'cases-sla-clear':
      filters.cases.sla = '';
      render();
      break;
    case 'case-nudge': {
      const row = ds.cases.find(c => c.id === id);
      if (!row) break;
      const target = row.interviewer ? '@' + row.interviewer + ' ' : '';
      const isOffer = /offer|谈薪|终面/i.test(row.stage || '');
      const msg = isOffer
        ? `${target}麻烦同步下【${row.role}】候选人 ${row.name} 的${row.stage}最终结论与薪资定级建议（当前卡点：${row.next || '待推进'}），候选人手头可能还有其他进度，咱们尽量今天内定下来。`
        : `${target}麻烦抽空在系统里补一下【${row.role}】候选人 ${row.name} 的面试评价和通过/淘汰结论（当前阶段：${row.stage}，下一步：${row.next || '待确认'}），方便我这边及时推进或给候选人反馈，辛苦啦！`;
      await copyText(msg, '已复制催反馈/跟进话术');
      break;
    }
    case 'case-to-notes': {
      const row = ds.cases.find(c => c.id === id);
      if (!row) break;
      closeDialog();
      if (lcState.notes.caseId !== row.id) {
        lcState.notes = structuredClone(blankFlow.notes);
        lcState.aiOutputs.notes = '';
      }
      lcState.notes.caseId = row.id;
      lcState.notes.candidateName = row.name;
      openFlowTool('notes');
      saveLcState();
      navigate('lifecycle');
      break;
    }
    case 'case-to-offer': {
      const row = ds.cases.find(c => c.id === id);
      if (!row) break;
      closeDialog();
      if (lcState.offer.caseId !== row.id) {
        lcState.offer = structuredClone(blankFlow.offer);
        lcState.aiOutputs.offer = '';
      }
      lcState.offer.caseId = row.id;
      lcState.offer.candidateName = row.name;
      openFlowTool('offer');
      saveLcState();
      navigate('lifecycle');
      break;
    }
    case 'case-advance': {
      const [cid, nextStage] = id.split('|');
      const row = ds.cases.find(c => c.id === cid);
      if (!row || !nextStage) break;
      await saveChange(draft => {
        const target = draft.cases.find(c => c.id === cid);
        target.stage = nextStage;
        target.asOf = day();
        target.localUpdatedAt = new Date().toISOString();
        target.localEvidence = '看板一键推进至「' + nextStage + '」';
      }, '看板推进 · ' + row.name + ' → ' + nextStage, 'case', cid);
      break;
    }
    case 'csv-export': exportCasesCsv(); break;
    case 'csv-template': downloadCsvTemplate(); break;
    case 'csv-import': document.querySelector('#csv-upload').click(); break;
    case 'sync-bind-save': void bindLocalSyncFile('save'); break;
    case 'sync-bind-open': void bindLocalSyncFile('open'); break;
    case 'export-html': exportStandaloneHtml(); break;
    case 'cloud-push-now': void pushToCloudGist(); break;
    case 'cloud-pull-now': void pullFromCloudGist(); break;
    case 'cloud-sync-open': {
      const cfg = getCloudConfig();
      openDialog(
        '☁ GitHub Gist 免费个人云同步',
        '<p class="muted compact">通过你自己的 GitHub 私有 Gist 免费保存和跨设备同步所有工作台数据（Token 仅存本机浏览器，不上传至任何第三方服务器）。</p>' +
        '<p class="compact" style="margin-top:8px">👉 <a href="https://github.com/settings/tokens/new?scopes=gist&description=AI-Recruiting-Workbench" target="_blank" rel="noopener noreferrer">点此一键前往 GitHub 生成仅含 gist 权限的 Token ↗</a></p>' +
        '<form id="cloud-sync-form" class="blockgap"><div class="form-grid">' +
        '<label class="field wide"><span>GitHub Personal Access Token（需勾选 gist）*</span><input name="token" type="password" required placeholder="ghp_xxxxxxxxxxxx 或 github_pat_xxxx" value="' + esc(cfg.token || '') + '"></label>' +
        '<label class="field wide"><span>私有 Gist ID（首次留空将自动新建；换新电脑可留空直接点拉取自动查找）</span><input name="gistId" placeholder="留空自动创建或自动查找" value="' + esc(cfg.gistId || '') + '"></label>' +
        '<label class="field wide"><span class="hgap" style="font-weight:500;cursor:pointer"><input type="checkbox" name="autoPush"' + (cfg.autoPush !== false ? ' checked' : '') + ' style="width:16px;height:16px;accent-color:var(--accent)">每次修改自动同步到云端（推荐）</span></label>' +
        '</div><div class="form-actions">' +
        '<button type="button" class="btn" data-cmd="close">取消</button>' +
        '<button type="button" class="btn" id="cloud-pull-btn">↓ 从云端拉取</button>' +
        '<button type="submit" class="btn primary">保存并上传到云端</button>' +
        '</div></form>'
      );
      const form = document.querySelector('#cloud-sync-form');
      const saveFormCfg = () => {
        const fd = new FormData(form);
        const next = {
          token: String(fd.get('token') || '').trim(),
          gistId: String(fd.get('gistId') || '').trim(),
          autoPush: fd.get('autoPush') === 'on'
        };
        saveCloudConfig(next);
        updateSaveIndicator();
        return next;
      };
      document.querySelector('#cloud-pull-btn')?.addEventListener('click', async () => {
        const next = saveFormCfg();
        if (!next.token) { notify('请先填写 GitHub Token'); return; }
        await pullFromCloudGist();
      });
      form?.addEventListener('submit', async ev => {
        ev.preventDefault();
        const next = saveFormCfg();
        if (!next.token) return;
        const ok = await pushToCloudGist();
        if (ok) closeDialog();
      });
      break;
    }
    case 'install-app': {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice.catch(() => null);
        if (choice?.outcome === 'accepted') {
          deferredInstallPrompt = null;
          notify('正在安装桌面应用，稍后可在桌面或开始菜单打开！');
        }
        break;
      }
      openDialog(
        '安装为电脑桌面端 App（支持离线使用）',
        '<p class="muted compact">本工作台已支持 PWA 原生桌面应用模式与 Windows 独立窗口模式，安装后无浏览器地址栏、支持离线打开、数据本地独立保存：</p>' +
        '<dl class="detail-grid">' +
        '<dt>方式 1 · 一键安装</dt><dd>在 Edge / Chrome 地址栏右侧点击「安装应用 / 把此站点作为应用安装」图标（或浏览器右上角 ⋮ → 应用 → 将此站点安装为应用），即可生成桌面快捷图标。</dd>' +
        '<dt>方式 2 · 离线单文件</dt><dd>点击下方「下载专属离线版 (.html)」保存到桌面，双击即可独立使用，不依赖网络。</dd>' +
        '<dt>方式 3 · Win 独立窗</dt><dd>本地克隆仓库后运行 <code>npm run desktop</code>，或运行 <code>desktop/install-shortcut.ps1</code> 直接在桌面生成应用快捷方式。</dd>' +
        '</dl>' +
        '<div class="form-actions"><button class="btn" data-cmd="close">知道了</button><button class="btn primary" data-cmd="export-html">⬇ 下载专属离线版 (.html)</button></div>'
      );
      break;
    }
    case 'start-clean-open': {
      const ws = currentWorkspace();
      openDialog(
        '清空示例数据，开启你的真实招聘工作台',
        '<p class="muted compact">仅移除未改动的示例，保留已编辑、新增及导入的记录，为你初始化一个干净的真实工作台，所有新增数据都会自动记忆在本机。</p>' +
        '<form id="clean-start-form" class="blockgap"><div class="form-grid">' +
        '<label class="field"><span>你的公司 / 团队名称 *</span><input name="org" required maxlength="30" placeholder="例如：XX 科技有限公司"></label>' +
        '<label class="field"><span>你的姓名 / 昵称 *</span><input name="ownerName" required maxlength="20" placeholder="例如：张敏"></label>' +
        '<label class="field"><span>你的角色头衔</span><input name="ownerRole" value="' + esc(ws.ownerRole || '招聘 BP') + '"></label>' +
        '<label class="field"><span>当前招聘周期结束日</span><input name="periodEnd" type="date" value="' + esc(ws.period?.end || '2026-12-31') + '"></label>' +
        '</div><div class="form-actions"><button type="button" class="btn" data-cmd="close">取消</button><button type="submit" class="btn primary">清空示例并开始使用</button></div></form>'
      );
      document.querySelector('#clean-start-form')?.addEventListener('submit', async ev => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const org = String(fd.get('org') || '').trim();
        const ownerName = String(fd.get('ownerName') || '').trim();
        const ownerRole = String(fd.get('ownerRole') || '').trim() || '招聘 BP';
        const periodEnd = String(fd.get('periodEnd') || '2026-12-31');
        reportWeek = '';
        if (periodEnd < day()) { notify('结束日不能早于业务核对日'); return; }
        if (await saveChange(draft => {
          startPersonal(draft);
          draft.customWorkspace = {
            ...draft.customWorkspace, org, ownerName, ownerRole,
            subtitle: org + ' · 招聘全流程跟进与交付工作台',
            periodStart: draft.customWorkspace?.periodStart || day(), periodEnd
          };
        }, '初始化个人真实招聘工作台', 'settings', 'clean-slate')) {
          notify('已移除未改动的示例，保留个人记录');
        }
      });
      break;
    }
    case 'workspace-settings': openWorkspaceSettings(); break;
    case 'biz-detail': showBiz(id); break;
    case 'source-detail': sourceDetail(id); break;
    case 'scope': openDialog('候选人收录范围', '<p>' + esc(activePack().scope || '') + '</p>'); break;
    case 'export': exportBackup(); break;
    case 'import': document.querySelector('#upload').click(); break;
    case 'restore-confirm':
      if (pendingBackup) {
        exportBackup();
        const backup = pendingBackup;
        if (await saveChange(d => Object.assign(d, structuredClone(backup)), '恢复工作台备份', 'restore', 'backup')) pendingBackup = null;
      }
      break;
    case 'reset-open':
      openDialog(
        '重置为示例数据',
        '<p>此操作将清空当前浏览器中的所有本地编辑记录，恢复到当前行业的初始示例状态。重置前会自动下载一份当前数据备份。</p>' +
        '<div class="form-actions"><button class="btn" data-cmd="close">取消</button><button class="btn danger" data-cmd="reset-confirm">备份并重置</button></div>'
      );
      break;
    case 'reset-confirm':
      exportBackup();
      await saveChange(d => Object.assign(d, emptyState(ds.activeIndustry || 'tech-ai')), '重置为初始示例数据', 'reset', 'seed');
      break;
    case 'workspace-industry': {
      const targetInd = (seed.presets?.industries || []).find(i => i.id === id);
      if (!targetInd || id === (ds.activeIndustry || 'tech-ai')) break;
      openDialog(
        '切换行业示例工作台 · ' + targetInd.name,
        '<p>将工作台的岗位需求、候选人跟进、业务面试题与周报对账切换为「' + esc(targetInd.name) + '」完整示例。本地记录和自定义流程会被替换，切换前会下载当前 JSON 备份。</p>' +
        '<div class="form-actions"><button class="btn" data-cmd="close">取消</button><button class="btn primary" data-cmd="workspace-industry-confirm" data-id="' + esc(id) + '">确认切换行业示例</button></div>'
      );
      break;
    }
    case 'workspace-industry-confirm': {
      const targetInd = (seed.presets?.industries || []).find(i => i.id === id);
      if (!targetInd) break;
      exportBackup();
      reportWeek = '';
      if (typeof syncLifecycleIndustry === 'function') syncLifecycleIndustry(id);
      await saveChange(d => Object.assign(d, emptyState(id)), '已切换至「' + targetInd.name + '」示例工作台', 'switch-industry', id);
      break;
    }
  }
});

window.addEventListener('popstate', () => navigate(location.hash.slice(1), false));
syncChrome();
updateSaveIndicator();
navigate(location.hash.slice(1) || 'home', false);
