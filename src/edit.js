const recordLists = {role: 'roles', case: 'cases', action: 'actions'};
const recordNames = {role: '岗位', case: '候选人', action: '事项'};
const recordFields = {
  role: [
    {key: 'title', label: '岗位名称', required: true, wide: true},
    {key: 'track', label: '招聘类型', options: ['校招', '社招', '校社招均可', '待确认'], required: true},
    {key: 'scope', label: '需求范围', options: ['部门需求', '评审储备'], required: true},
    {key: 'status', label: '当前状态', required: true, list: ['需求待核对', '寻访中', '面试中', '待终试', '录用审批中', '已到岗', '暂缓招聘', '已关闭']},
    {key: 'owner', label: '对接人'},
    {key: 'reqNumber', label: '需求编号'},
    {key: 'hcApproval', label: '编制审批状态', list: ['待核对', '待提报', '审批中', '已批准', '已退回', '已撤回']},
    {key: 'agreedStart', label: '约定到岗日', kind: 'date'},
    {key: 'hc', label: '确认名额', kind: 'number', hint: '未核实可留空'},
    {key: 'priority', label: '优先级', hint: '按需求方确认填写'},
    {key: 'focus', label: '业务需求与面试重点', kind: 'textarea', wide: true},
    {key: 'notes', label: '进展与下一步', kind: 'textarea', wide: true}
  ],
  case: [
    {key: 'name', label: '候选人姓名', required: true},
    {key: 'track', label: '招聘类型', options: ['校招', '社招'], required: true},
    {key: 'role', label: '应聘岗位', required: true, roleList: true},
    {key: 'linkedRoleId', label: '关联用人需求', kind: 'roleRef', wide: true},
    {key: 'phone', label: '手机 / 微信', hint: '方便电话邀约与回访'},
    {key: 'channel', label: '来源渠道', list: ['BOSS直聘', '猎聘', '内部推荐', '校招官网', '脉脉', '智联/前程']},
    {key: 'expectedSalary', label: '期望薪资', hint: '如 18K·14薪'},
    {key: 'interviewer', label: '对接面试官', hint: '如 陈工 / 苏总监'},
    {key: 'stage', label: '当前阶段', required: true, options: ['待筛选', '邀约中', '待一面', '一面待反馈', '一面通过', '复试已排期', '复试待反馈', '二面通过', '待终面', '终面待反馈', '终面通过', '终面未通过', '录用审批中', 'Offer 已发', 'Offer 已签回', '已入职', '已淘汰', '已退出', '暂缓']},
    {key: 'asOf', label: '进展确认日期', kind: 'date', required: true},
    {key: 'due', label: '下次跟进日期', kind: 'date'},
    {key: 'next', label: '下一步', kind: 'textarea', wide: true},
    {key: 'notes', label: '进展记录', kind: 'textarea', wide: true}
  ],
  action: [
    {key: 'title', label: '事项名称', required: true, wide: true},
    {key: 'role', label: '关联岗位或业务', roleList: true},
    {key: 'due', label: '截止日期', kind: 'date'},
    {key: 'status', label: '处理状态', options: ['待推进', '待核对', '进行中', '等待反馈', '已完成'], required: true},
    {key: 'owner', label: '跟进人', hint: '如招聘负责人或业务对接人'},
    {key: 'reason', label: '跟进内容', kind: 'textarea', wide: true}
  ]
};
const localEvidenceField = {
  key: 'localEvidence',
  label: '本次更新依据',
  kind: 'textarea',
  wide: true,
  required: true,
  hint: '填写来源标题、确认人及结论，也可粘贴文档链接'
};

function recordLabel(row) {
  return row.name || row.title || '未命名';
}

function recordDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? String(value) : new Intl.DateTimeFormat('zh-CN', {
    timeZone: currentWorkspace().timeZone || 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    year: 'numeric',
    hourCycle: 'h23'
  }).format(date);
}

function eligibleDemand(role) {
  return ['部门需求', '评审储备'].includes(role.scope);
}

function recordValue(value, field) {
  if (field?.kind === 'roleRef') {
    if (!value) return '未关联';
    const role = ds.roles.find(item => item.id === value);
    return role ? command('role-detail', role.id, role.title, 'table-link') : '原需求待核对';
  }
  return esc(value === '' || value == null ? '待补充' : value);
}

function recordPairs(fields, row) {
  return '<dl class="detail-grid">' + fields.map(field =>
    '<dt>' + esc(field.label) + '</dt><dd>' + recordValue(row[field.key], field) + '</dd>'
  ).join('') + '</dl>';
}

function recordHistory(type, id) {
  return ds.history.filter(item => item.type === type && item.id === id);
}

function recordDetail(type, row) {
  const history = recordHistory(type, row.id);
  const pack = activePack();
  const first = (pack[recordLists[type]] || []).find(item => item.id === row.id) || history.find(item => item.after)?.after;
  const defs = recordFields[type].slice();
  if (type === 'action' && row.flowRef) defs.push({key: 'flowChecklist', label: '环节核对记录'});
  if (type === 'role') {
    if (row.key) defs.splice(2, 0, {key: 'target', label: '周期入职目标（人）'});
    defs.push({key: 'asOf', label: '状态日期'});
  }
  const links = first?.sources?.length ? srcLinks(first.sources) : '';
  const current = recordPairs(defs, row);
  const localFields = [{key: 'when', label: '记录时间'}];
  if (row.localEvidence) localFields.push({key: 'localEvidence', label: '更新依据'});
  const local = row.localUpdatedAt ? '<h3 class="sources-heading">最近本地更新</h3>' + recordPairs(localFields, {
    when: recordDateTime(row.localUpdatedAt),
    localEvidence: row.localEvidence
  }) : '';
  const initial = history.length && first ? '<details class="blockgap"><summary>查看初始记录</summary>' + recordPairs(defs, first) +
    (first.localEvidence ? '<p class="note">' + esc(first.localEvidence) + '</p>' : '') + '</details>' : '';
  const past = history.slice().reverse().map(item => {
    const old = item.before, latest = item.after;
    let changes = '';
    if (old && latest) {
      changes = defs.filter(f => String(old[f.key] ?? '') !== String(latest[f.key] ?? '')).map(f =>
        '<div>' + esc(f.label) + '　' + recordValue(old[f.key], f) + ' → ' + recordValue(latest[f.key], f) + '</div>'
      ).join('');
    }
    const evidence = latest?.localEvidence ? '<div class="muted">' + esc(latest.localEvidence) + '</div>' : '';
    return '<details class="hist"><summary><time>' + esc(recordDateTime(item.at)) + '</time>' + esc(item.summary) + '</summary>' + changes + evidence + '</details>';
  }).join('');
  const toggle = type === 'action' ? command('action-toggle', row.id, isDone(row) ? '重新打开' : '标记完成') : '';
  const caseQuick = type === 'case'
    ? command('case-nudge', row.id, '📋 复制催反馈/跟进话术') +
      command('case-to-notes', row.id, '📝 写面试纪要') +
      command('case-to-offer', row.id, '💰 谈薪测算')
    : '';
  const delBtn = (type === 'role' && row.key) ? '' : command(type + '-delete', row.id, '删除', 'btn danger');
  openDialog(
    recordLabel(row),
    current +
    (links ? '<h3 class="sources-heading">初始资料</h3>' + links : '') +
    local +
    initial +
    (past ? '<h3 class="sources-heading">变更记录</h3>' + past : '') +
    '<div class="form-actions">' + delBtn + caseQuick + toggle + command(type + '-edit', row.id, '编辑' + recordNames[type], 'btn primary') + '</div>'
  );
}

function recordControl(field, value, locked = false) {
  const label = esc(field.label), name = esc(field.key), val = String(value ?? '');
  const required = field.required ? ' required' : '';
  const attr = ' name="' + name + '"' + required + (locked ? ' disabled' : '') +
    (field.hint ? ' placeholder="' + esc(field.hint) + '"' : '');
  let element;
  if (field.kind === 'roleRef') {
    element = '<select' + attr + '><option value="">未关联</option>' + ds.roles.filter(eligibleDemand).map(role =>
      '<option value="' + esc(role.id) + '"' + (role.id === val ? ' selected' : '') + '>' + esc(role.title) + ' · ' + esc(role.track) + '</option>'
    ).join('') + '</select>';
  } else if (field.options) {
    const choices = [...new Set([...(val ? [val] : []), ...field.options])];
    element = '<select' + attr + '>' + ((field.required && !val) ? '<option value="">请选择</option>' : '') +
      choices.map(opt => '<option value="' + esc(opt) + '"' + (opt === val ? ' selected' : '') + '>' + esc(opt) + '</option>').join('') + '</select>';
  } else if (field.kind === 'textarea') {
    element = '<textarea' + attr + ' rows="2" maxlength="3000">' + esc(val) + '</textarea>';
  } else {
    const choices = field.roleList ? [...new Set([...ds.roles.map(item => item.title), ...ds.cases.map(item => item.role)].filter(Boolean))] : field.list;
    const listId = 'record-options-' + name;
    element = '<input' + attr + ' type="' + (field.kind || 'text') + '" value="' + esc(val) + '"' +
      (field.kind === 'number' ? ' min="0" max="100000" step="1"' : ' maxlength="240"') + (choices ? ' list="' + listId + '"' : '') + '>';
    if (choices) element += '<datalist id="' + listId + '">' + choices.map(option => '<option value="' + esc(option) + '"></option>').join('') + '</datalist>';
  }
  return '<label class="field' + (field.wide ? ' wide' : '') + '"><span>' + label + (field.required ? ' *' : '') + '</span>' + element + '</label>';
}

function formCancel(type, row) {
  return row ? '<button type="button" class="btn" data-cmd="' + type + '-detail" data-id="' + esc(row.id) + '">取消</button>' :
    '<button type="button" class="btn" data-cmd="close">取消</button>';
}

function recordDuplicate(type, list, draftRow) {
  if (type === 'action' && draftRow.flowRef) {
    return list.some(r => r.id !== draftRow.id && r.flowRef === draftRow.flowRef);
  }
  const columns = type === 'case' ? ['name', 'track', 'role'] : type === 'role' ? ['title', 'scope', 'track'] : ['title', 'role'];
  const norm = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
  return list.some(r => r.id !== draftRow.id && columns.every(k => norm(r[k]) === norm(draftRow[k])));
}

function recordEditor(type, item) {
  const editing = !!item, listName = recordLists[type], fields = recordFields[type];
  const defaults = {
    role: {scope: '部门需求', status: '需求待核对', asOf: day()},
    case: {stage: '待筛选', asOf: day()},
    action: {status: '待推进'}
  };
  const row = item || {id: type + '-' + crypto.randomUUID(), sources: [], ...defaults[type]};
  const fixed = new Set(type === 'role' && row.key ? ['scope', 'track', 'title'] : []);
  const evidence = type === 'action'
    ? {...localEvidenceField, required: false, label: '补充说明或依据', hint: '计划可直接保存。标记完成时请填写结果。'}
    : localEvidenceField;
  const inputs = fields.map(field => recordControl(field, row[field.key], fixed.has(field.key))).join('');
  const title = (editing ? '编辑' : '新增') + recordNames[type];
  openDialog(
    title,
    '<form id="record-form"><div class="form-grid">' + inputs + recordControl(evidence, '') + '</div>' +
    '<div class="form-actions">' + formCancel(type, item) + '<button class="btn primary" type="submit">保存' + recordNames[type] + '</button></div></form>'
  );
  const form = document.querySelector('#record-form');
  form.addEventListener('input', e => { if (typeof e.target.setCustomValidity === 'function') e.target.setCustomValidity(''); });
  if (type === 'action') {
    form.addEventListener('change', e => {
      if (e.target.name === 'status') form.elements.localEvidence.setCustomValidity('');
    });
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form), updated = {...row};
    for (const f of [...fields, evidence]) {
      if (fixed.has(f.key)) continue;
      const value = String(fd.get(f.key) ?? '').trim();
      if (f.required && !value) {
        form.elements[f.key].setCustomValidity('请填写' + f.label);
        form.reportValidity();
        return;
      }
      updated[f.key] = f.kind === 'number' ? (value === '' ? null : Number(value)) : value;
    }
    updated.localUpdatedAt = new Date().toISOString();
    if (type === 'role') updated.asOf = day();
    if (type === 'case' && updated.linkedRoleId && !ds.roles.some(role => role.id === updated.linkedRoleId && eligibleDemand(role))) {
      notify('请重新选择关联用人需求。');
      return;
    }
    if (type === 'action' && (isDone(updated) || isDone(row)) && !updated.localEvidence) {
      const explanation = isDone(updated) ? '请填写完成结果及依据。' : '请填写重新打开原因。';
      form.elements.localEvidence.setCustomValidity(explanation);
      form.reportValidity();
      return;
    }
    if (type === 'action' && !isDone(row) && isDone(updated)) updated.previousOpenStatus = row.status;
    if (type === 'case' && updated.asOf > day()) {
      form.elements.asOf.setCustomValidity('进展确认日期须为今天或更早。');
      form.reportValidity();
      return;
    }
    if (recordDuplicate(type, ds[listName], updated)) {
      notify(type === 'case' ? '同名、同岗位、同渠道的候选人已有记录，请打开原记录。' : '已有同名的对应记录，请打开原记录。');
      return;
    }
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    const saved = await saveChange(draft => {
      const rows = draft[listName];
      if (recordDuplicate(type, rows, updated)) throw Error('已有相同记录，请回到列表核对。');
      if (editing) rows[rows.findIndex(r => r.id === row.id)] = updated;
      else rows.push(updated);
    }, (editing ? '更新' : '新增') + recordNames[type] + ' · ' + recordLabel(updated), type, row.id);
    if (!saved) button.disabled = false;
  });
}

function toggleRecordAction(row) {
  const reopening = isDone(row);
  const status = reopening ? (row.previousOpenStatus || '待推进') : '已完成';
  const title = reopening ? '重新打开事项' : '完成事项';
  const field = {
    ...localEvidenceField,
    label: reopening ? '重新打开原因' : '完成结果与依据',
    hint: reopening ? '记录需要继续跟进的事项' : '记录交付结果、确认人或文档链接'
  };
  openDialog(
    title,
    '<p>' + esc(row.title) + '</p><form id="record-toggle-form"><div class="blockgap">' + recordControl(field, '') + '</div>' +
    '<div class="form-actions">' + formCancel('action', row) + '<button class="btn primary" type="submit">' + (reopening ? '重新打开' : '确认完成') + '</button></div></form>'
  );
  const form = document.querySelector('#record-toggle-form');
  const note = form.elements.localEvidence;
  note.addEventListener('input', () => note.setCustomValidity(''));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!note.value.trim()) {
      note.setCustomValidity('请填写' + field.label);
      note.reportValidity();
      return;
    }
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    const saved = await saveChange(draft => {
      const updated = draft.actions.find(item => item.id === row.id);
      if (!reopening) updated.previousOpenStatus = updated.status;
      updated.status = status;
      updated.localUpdatedAt = new Date().toISOString();
      updated.localEvidence = note.value.trim();
    }, title + ' · ' + row.title, 'action', row.id);
    if (!saved) button.disabled = false;
  });
}

function deleteRecordPrompt(type, row) {
  openDialog(
    '确认删除' + recordNames[type],
    '<p>确定要删除「<strong>' + esc(recordLabel(row)) + '</strong>」吗？删除后将从当前工作台移除（已保留在操作前的历史备份中）。</p>' +
    '<div class="form-actions"><button class="btn" data-cmd="' + type + '-detail" data-id="' + esc(row.id) + '">取消</button>' +
    '<button class="btn danger" data-cmd="' + type + '-delete-confirm" data-id="' + esc(row.id) + '">确认删除</button></div>'
  );
}

function recordEvent(cmd, id) {
  const match = /^(role|case|action)-(new|detail|edit|toggle|delete|delete-confirm)$/.exec(cmd);
  if (!match) return false;
  const [, type, operation] = match;
  if (operation === 'toggle' && type !== 'action') return false;
  if (operation === 'new') { recordEditor(type, null); return true; }
  const row = ds[recordLists[type]].find(item => item.id === id);
  if (!row) { notify('未找到这条记录，请刷新列表。'); return true; }
  if (operation === 'detail') recordDetail(type, row);
  else if (operation === 'edit') recordEditor(type, row);
  else if (operation === 'delete') deleteRecordPrompt(type, row);
  else if (operation === 'delete-confirm') {
    void saveChange(draft => {
      draft.cleanSlate = true;
      draft[recordLists[type]] = draft[recordLists[type]].filter(item => item.id !== id);
    }, '删除' + recordNames[type] + ' · ' + recordLabel(row), type, id).then(ok => {
      if (ok) notify('已删除「' + recordLabel(row) + '」');
    });
  }
  else toggleRecordAction(row);
  return true;
}
