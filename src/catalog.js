const JOB_CATALOG = seed.jobCatalog || {version: 1, asOf: '', salaryNote: '', industries: []};

function catalogIndustries() {
  return Array.isArray(JOB_CATALOG.industries) ? JOB_CATALOG.industries : [];
}

function catalogRole(industryId, templateId) {
  const industry = catalogIndustries().find(item => item.id === industryId);
  return industry?.roles?.find(item => item.templateId === templateId || item.id === templateId) || null;
}

function catalogRoleForTemplate(role, industry = getIndustry?.()) {
  return role ? catalogRole(industry?.id, role.id) : null;
}

function catalogRoleCards(query = '') {
  const q = String(query || '').trim().toLocaleLowerCase();
  return catalogIndustries().flatMap(ind => (ind.roles || []).map(role => ({ind, role})))
    .filter(({ind, role}) => !q || [ind.name, role.title, role.track, ...(role.keywords || []), ...(role.requirements?.mustHave || [])]
      .join(' ').toLocaleLowerCase().includes(q))
    .map(({ind, role}) => '<article class="panel catalog-card"><div class="split-line"><div><span class="meta">' + esc(ind.name) + ' · ' + esc(role.track) + '</span><h3>' + esc(role.title) + '</h3></div>' + chip(role.salary?.display || '薪资待核', 'blue') + '</div>' +
      '<p class="meta">' + esc(role.salary?.variable || '') + ' · ' + esc(role.salary?.months || 12) + ' 薪</p>' +
      '<h4>硬性要求</h4><ul>' + (role.requirements?.mustHave || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      '<h4>加分项</h4><p class="compact">' + esc((role.requirements?.niceToHave || []).join('；') || '待补充') + '</p>' +
      '<div class="form-actions"><button class="btn primary" data-cmd="job-catalog-use" data-id="' + esc(ind.id + '|' + role.templateId) + '">应用到全流程招聘</button></div></article>')
    .join('') || '<p class="empty">没有匹配的岗位。可在全流程招聘中新增自定义岗位。</p>';
}

function openJobCatalogDialog() {
  const count = catalogIndustries().reduce((sum, item) => sum + (item.roles || []).length, 0);
  openDialog('岗位信息数据库', '<p class="muted compact">已收录 ' + catalogIndustries().length + ' 个行业、' + count + ' 个岗位模板。内容来自工作台岗位模板的结构化规划参考，薪资区间需结合城市、职级和公司制度复核。岗位库可直接生成需求澄清、JD、寻访表达式和面试题，减少重复调用大模型。</p>' +
    '<label class="field wide"><span>搜索行业、岗位、技能或要求</span><input id="job-catalog-search" placeholder="例如：Java、临床、B2B、嵌入式"></label>' +
    '<div id="job-catalog-body" class="catalog-grid">' + catalogRoleCards() + '</div>');
  const input = document.querySelector('#job-catalog-search');
  input?.addEventListener('input', () => { document.querySelector('#job-catalog-body').innerHTML = catalogRoleCards(input.value); });
}

function useJobCatalogRole(id) {
  const [industryId, templateId] = String(id || '').split('|');
  const role = catalogRole(industryId, templateId);
  if (!role || typeof loadTemplateIntoState !== 'function') return;
  loadTemplateIntoState(industryId, templateId);
  lcState.step = 'intake';
  closeDialog();
  navigate('lifecycle');
  notify('已载入岗位库模板：' + role.title + '。需求、JD、寻访与面试题优先使用本地模板。');
}
