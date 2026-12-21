'use strict';

// Stable IDs select tools. Labels, sequence and visibility belong to one role and hiring track.
const workflowTools = {
  intake: '需求发掘', jd: 'JD 生成自查', sourcing: '渠道寻访', screen: '简历筛选',
  interview: '面试题设计', notes: '面试纪要分析', offer: '谈薪与防鸽'
};
const defaultSteps = () => Object.entries(workflowTools).map(([id, label]) => ({id, label}));
const flowKey = () => JSON.stringify([lcState.industryId, lcState.roleId, lcState.track]);
const workflowSteps = () => ds.workflows?.[flowKey()]?.steps || defaultSteps();
const flowNumber = index => String(index + 1).padStart(2, '0');
const customStep = (label, checklist = '') => ({id: 'extra-' + crypto.randomUUID(), label, checklist});
const isCustomStep = step => step.id.startsWith('extra-');
const checklistLines = text => [...new Set((text || '').split('\n').map(s => s.trim()).filter(Boolean))];

function validWorkflows(flows) {
  if (flows === undefined) return true; // Backups from earlier versions.
  if (!plain(flows)) return false;
  return Object.entries(flows).every(([key, flow]) => {
    let scope;
    try { scope = JSON.parse(key); } catch { return false; }
    if (!Array.isArray(scope) || scope.length !== 3 || !scope.every(s => typeof s === 'string' && s.trim())) return false;
    if (!plain(flow) || !Array.isArray(flow.steps) || !flow.steps.length || !Array.isArray(flow.removed)) return false;
    const ids = new Set();
    return [...flow.steps, ...flow.removed].every(step => {
      if (!plain(step) || typeof step.id !== 'string' || ids.has(step.id) ||
          typeof step.label !== 'string' || !step.label.trim() || step.label.length > 40) return false;
      ids.add(step.id);
      if (Object.hasOwn(workflowTools, step.id)) return true;
      return /^extra-[a-f0-9-]{36}$/.test(step.id) && typeof step.checklist === 'string' && step.checklist.length <= 2000;
    });
  });
}

// Recipes are editable starting points. Applying a recipe never changes a candidate's stage.
const workflowRecipes = [
  ['快速补招', 'intake', 'screen', 'notes', 'offer'],
  ['校招批次', 'intake', 'jd', 'sourcing', 'screen',
    ['笔试与批次安排', '确认场次、补考与无障碍安排\n统一评分标准和阅卷分工\n记录结果通知时间'],
    'interview', 'notes', 'offer', ['签约与到岗', '确认实习或毕业时间\n核对签约材料和办理进度\n确认报到日期与联系人']],
  ['HRBP 编制评审', 'intake', ['编制审批', '确认新增或替补及业务依据\n核对预算、成本中心与批准名额\n记录审批人和期望到岗日'],
    'jd', 'sourcing', 'screen', 'interview', 'notes', ['录用校准', '核实面试反馈分歧与缺失证据\n确认定级和薪酬审批\n约定反馈负责人和时间'], 'offer'],
  ['产研技术面', 'intake', 'jd', 'sourcing', 'screen', 'interview',
    ['技术实操', '统一脱敏题目和时间限制\n评估实现思路、边界和测试\n记录个人贡献与可复核证据'], 'notes',
    ['业务复试', '核对协作、交付和取舍实例\n确认上一轮待核实项\n收齐独立反馈'], 'offer'],
  ['制造与一线用工', 'intake', 'sourcing', 'screen',
    ['班次与工位确认', '说明地点、排班、计薪与安全要求\n核对实际岗位必需资质\n确认可到岗时间'],
    ['岗位实操', '确认安全培训和现场监护安排\n使用统一的模拟任务\n记录质量与安全操作证据'], 'notes', 'offer'],
  ['电商与内容', 'intake', 'jd', 'sourcing', 'screen',
    ['作品集复核', '只看获准分享的脱敏材料\n确认个人贡献、归因周期与投入\n核对退款口径及真实增量'], 'interview', 'notes', 'offer'],
  ['医药与合规岗位', 'intake', 'jd', 'screen',
    ['执业与合规核验', '请业务方确认适用地区和岗位必要资质\n在授权范围内核对有效期与适用范围\n记录核验结果，不保存证件原件'], 'interview', 'notes', 'offer'],
  ['金融与企业销售', 'intake', 'sourcing', 'screen', 'interview',
    ['客户方案演练', '使用虚构客户，避免索取客户名单\n核实签约、回款和个人业绩口径\n记录合规边界与异议处理'], 'notes', 'offer'],
  ['门店与连锁服务', 'intake', 'sourcing', 'screen',
    ['门店情景演练', '说明门店、工时和高峰班次\n以模拟退换货场景观察沟通\n记录交接与投诉升级方式'], 'notes', 'offer',
    ['入职交接', '核对门店和报到人\n确认带教负责人和首班时间']]
];

// A shortcut may open a hidden built-in tool for one visit, without editing the saved plan.
let temporaryTool = null;
function openFlowTool(id) {
  temporaryTool = {key: flowKey(), id};
  lcState.step = id;
}

function currentWorkflow() {
  const steps = workflowSteps();
  const index = steps.findIndex(s => s.id === lcState.step);
  if (index < 0 && temporaryTool?.id === lcState.step && temporaryTool.key === flowKey() &&
      Object.hasOwn(workflowTools, lcState.step)) {
    return {steps, index, step: {id: lcState.step, label: workflowTools[lcState.step]}};
  }
  temporaryTool = null;
  const step = steps[Math.max(0, index)];
  lcState.step = step.id;
  return {steps, index: Math.max(0, index), step};
}

function workflowNav({steps, index, step}) {
  const status = index < 0 ? '临时工具 · ' + esc(step.label) : '第 ' + (index + 1) + ' 步，共 ' + steps.length + ' 步';
  return '<div class="flow-bar"><div><b>招聘流程</b><span class="meta">' + status + '</span></div>' +
    command('lc-configure', '', '自定义流程', 'btn flow-config') + '</div>' +
    '<nav class="stepper" aria-label="招聘流程">' + steps.map(({id, label}, i) =>
      '<button class="step-btn' + (index === i ? ' active' : '') + '" data-cmd="lc-step" data-id="' + esc(id) + '"' +
      (index === i ? ' aria-current="step"' : '') + '><span class="step-num">STEP ' + flowNumber(i) +
      '</span><strong>' + esc(label) + '</strong></button>').join('') + '</nav>';
}

function workflowFooter() {
  const {steps, index} = currentWorkflow();
  const previous = steps[index - 1], next = steps[index + 1];
  return '<div class="form-actions flow-footer">' +
    (previous ? command('lc-step', previous.id, '上一步') : '') +
    (next ? command('lc-step', next.id, (index < 0 ? '回到流程 · ' : '下一步 · ') + next.label + ' →', 'btn primary')
      : command('nav', 'report', '查看周报与对账 →', 'btn primary')) + '</div>';
}

function workflowTitle() {
  const {step, index} = currentWorkflow();
  return '<h2 class="flow-title">' + (index < 0 ? '' : '<span>' + flowNumber(index) + '</span>') + esc(step.label) + '</h2>';
}

function flowOptions(key) {
  const options = workflowRecipes.map(([label, ...recipe]) => ({
    label,
    build: () => recipe.map(item => Array.isArray(item) ? customStep(...item) : {id: item, label: workflowTools[item]})
  }));
  for (const [source, flow] of Object.entries(ds.workflows || {})) {
    if (source === key) continue;
    const [industryId, roleId, track] = JSON.parse(source);
    const industry = getIndustry(industryId);
    const role = getRoleTemplatesForIndustry(industry).find(r => r.id === roleId);
    if (role) options.push({
      label: '复制 · ' + role.name + ' / ' + track,
      build: () => flow.steps.map(s => isCustomStep(s) ? customStep(s.label, s.checklist) : {...s})
    });
  }
  return options;
}

function openWorkflowEditor() {
  const key = flowKey(), options = flowOptions(key);
  const roleName = getRoleTemplate().name, track = lcState.track;
  let draft = structuredClone(ds.workflows?.[key] || {steps: defaultSteps(), removed: []});
  const undo = [];
  openDialog('自定义招聘流程',
    '<div id="flow-editor"><div class="flow-scope">' + esc(roleName) + ' · ' + esc(track) + '</div>' +
    '<div class="flow-templates"><select aria-label="选择流程模板" id="flow-template">' +
    options.map((o, i) => '<option value="' + i + '">' + esc(o.label) + '</option>').join('') +
    '</select><button type="button" class="btn" data-flow="apply">套用模板</button>' +
    '<button type="button" class="link-btn" data-flow="reset">恢复默认</button></div>' +
    '<p class="meta">直接改名，拖动序号或用箭头排序。移除的环节可恢复，候选人阶段保持不变。</p>' +
    '<div id="flow-list"></div><div id="flow-additions"></div>' +
    '<div class="flow-controls"><button class="link-btn" data-flow="undo">撤销调整</button>' +
    '<div role="alert" id="flow-error"></div><button class="btn" data-cmd="close">取消</button>' +
    '<button type="button" class="btn primary" data-flow="save">保存流程</button></div></div>');
  const root = dialog.querySelector('#flow-editor');
  const list = root.querySelector('#flow-list');
  const error = root.querySelector('#flow-error');
  const position = node => Number(node.closest('[data-pos]').dataset.pos);
  function paint(focus = -1, select = false) {
    error.textContent = '';
    list.innerHTML = draft.steps.map((step, i) => {
      const action = (cmd, icon, label, disabled) => '<button type="button" data-flow="' + cmd +
        '" aria-label="' + label + '第' + (i + 1) + '步" title="' + label + '"' + (disabled ? ' disabled' : '') + '>' + icon + '</button>';
      return '<div class="flow-row" data-pos="' + i + '">' +
        '<span draggable="true" title="拖动排序" class="flow-grip">' + flowNumber(i) + '</span>' +
        '<input aria-label="第' + (i + 1) + '步名称" maxlength="40" placeholder="输入环节名称" value="' + esc(step.label) + '">' +
        '<span class="flow-kind">' + esc(isCustomStep(step) ? '自定义' : step.label !== workflowTools[step.id] ? workflowTools[step.id] : '') + '</span>' +
        '<div class="flow-tools">' + action('up', '↑', '上移', !i) + action('down', '↓', '下移', i === draft.steps.length - 1) +
        action('remove', '移除', '移除', draft.steps.length === 1) + '</div>' +
        (isCustomStep(step) ? '<details' + (select && i === focus ? ' open' : '') + '><summary>核对清单 · ' +
          checklistLines(step.checklist).length + ' 项</summary><textarea rows="3" maxlength="2000" aria-label="核对清单，每行一项" ' +
          'placeholder="每行一项，例如确认面试官、场次和反馈时限">' + esc(step.checklist) + '</textarea></details>' : '') + '</div>';
    }).join('');
    root.querySelector('#flow-additions').innerHTML =
      '<button type="button" class="btn flow-add" data-flow="add">＋ 添加环节</button>' +
      (draft.removed.length ? '<select id="flow-removed" aria-label="已移除的环节">' + draft.removed.map((s, i) =>
        '<option value="' + i + '">' + esc(s.label) + '</option>').join('') +
        '</select><button class="btn" data-flow="restore">加回流程</button>' : '');
    root.querySelector('[data-flow="undo"]').disabled = !undo.length;
    const target = list.children[focus]?.querySelector('input');
    if (target) {
      target.focus({preventScroll: true});
      if (select) target.select();
      target.closest('.flow-row').scrollIntoView({block: 'nearest'});
    }
  }
  function snapshot() {
    undo.push(structuredClone(draft));
    if (undo.length > 30) undo.shift();
  }
  function move(from, to) {
    if (from === to || from < 0 || to < 0 || to >= draft.steps.length) return;
    snapshot();
    draft.steps.splice(to, 0, draft.steps.splice(from, 1)[0]);
    paint(to);
  }
  function replace(steps) {
    snapshot();
    // Reapplying the same template should keep the original task and checklist identity.
    const pool = [...draft.steps, ...draft.removed];
    for (const step of steps.filter(isCustomStep)) {
      const previous = pool.find(s => isCustomStep(s) && s.label === step.label && s.checklist === step.checklist);
      if (previous) step.id = previous.id;
    }
    const ids = new Set(steps.map(s => s.id));
    const previous = [...draft.steps, ...draft.removed].filter(s => !ids.has(s.id) && s.label.trim());
    draft = {steps, removed: previous};
    paint();
    dialog.scrollTop = 0;
  }
  root.addEventListener('input', e => {
    const field = e.target;
    if (!list.contains(field)) return;
    const step = draft.steps[position(field)];
    if (field.matches('input')) {
      step.label = field.value;
      if (!isCustomStep(step)) field.nextElementSibling.textContent = step.label === workflowTools[step.id] ? '' : workflowTools[step.id];
    }
    if (field.matches('textarea')) {
      step.checklist = field.value;
      field.previousElementSibling.textContent = '核对清单 · ' + checklistLines(step.checklist).length + ' 项';
    }
    error.textContent = '';
  });
  root.addEventListener('click', async e => {
    const btn = e.target.closest('[data-flow]');
    if (!btn) return;
    const cmd = btn.dataset.flow, i = list.contains(btn) ? position(btn) : -1;
    const {steps, removed} = draft;
    switch (cmd) {
      case 'up': return move(i, i - 1);
      case 'down': return move(i, i + 1);
      case 'add':
        snapshot();
        steps.push(customStep('新环节'));
        return paint(steps.length - 1, true);
      case 'remove': {
        if (steps.length <= 1) return;
        snapshot();
        const [step] = steps.splice(i, 1);
        if (!step.label.trim() && !isCustomStep(step)) step.label = workflowTools[step.id];
        if (step.label.trim()) removed.unshift(step);
        return paint(Math.min(i, steps.length - 1));
      }
      case 'restore':
        snapshot();
        steps.push(removed.splice(Number(root.querySelector('#flow-removed').value), 1)[0]);
        return paint(steps.length - 1);
      case 'undo':
        if (undo.length) draft = undo.pop();
        return paint();
      case 'reset': return replace(defaultSteps());
      case 'apply': return replace(options[Number(root.querySelector('#flow-template').value)].build());
      case 'save': {
        const seen = new Set();
        for (const [index, step] of steps.entries()) {
          const label = step.label.trim();
          if (!label || seen.has(label)) {
            error.textContent = label ? '请区分同名环节' : '请填写环节名称';
            list.children[index].querySelector('input').focus();
            return;
          }
          seen.add(label);
          step.label = label;
        }
        if (key !== flowKey()) {
          error.textContent = '岗位已切换，请重新打开';
          return;
        }
        if (JSON.stringify(draft) === JSON.stringify(ds.workflows?.[key] || {steps: defaultSteps(), removed: []})) {
          closeDialog();
          return;
        }
        btn.disabled = true;
        const saved = structuredClone(draft);
        const ok = await saveChange(state => {
          (state.workflows ||= {})[key] = saved;
        }, '调整招聘流程 · ' + roleName + ' · ' + track, 'workflow', key);
        if (ok) notify('已保存 ' + steps.length + ' 个环节，仅对当前岗位和类型生效');
        else {
          btn.disabled = false;
          error.textContent = '未保存，请检查本机存储';
        }
      }
    }
  });
  let dragging = -1;
  list.addEventListener('dragstart', e => {
    if (!e.target.closest('.flow-grip')) return;
    dragging = position(e.target);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(dragging + 1));
  });
  list.addEventListener('dragover', e => {
    if (dragging < 0) return;
    e.preventDefault();
    const row = e.target.closest('.flow-row');
    for (const item of list.children) item.classList.toggle('flow-over', item === row);
  });
  function endDrag() {
    dragging = -1;
    for (const item of list.children) item.classList.remove('flow-over');
  }
  list.addEventListener('drop', e => {
    if (dragging < 0) return;
    e.preventDefault();
    if (e.target.closest('.flow-row')) move(dragging, position(e.target));
    endDrag();
  });
  list.addEventListener('dragend', endDrag);
  paint();
}

function flowContext() {
  const {step} = currentWorkflow();
  const person = ds.cases.find(c => c.id === lcState.flowPerson);
  const key = JSON.stringify([flowKey(), step.id, person?.id || '']);
  const action = ds.actions.find(row => row.flowRef === key);
  const draft = lcState.flowDrafts?.[key] || {
    owner: action?.owner || '', due: action?.due || '', note: action?.reason || '',
    done: Array.isArray(action?.flowDone) ? action.flowDone : []
  };
  return {step, person, key, action, draft, items: checklistLines(step.checklist)};
}

function renderCustomStep(role) {
  const {person, action, draft, items} = flowContext();
  const left = '<section class="panel"><div class="panel-head">' + workflowTitle() + chip(lcState.track, 'blue') + '</div>' +
    '<div class="form-grid flow-record"><label class="field wide"><span>跟进对象</span>' +
    '<select id="flow-person"><option value="">岗位整体 · ' + esc(role.name) + '</option>' + ds.cases.map(c =>
      '<option value="' + esc(c.id) + '"' + (person?.id === c.id ? ' selected' : '') + '>' +
      esc([c.name, c.role, c.track].filter(Boolean).join(' · ')) + '</option>').join('') + '</select></label>' +
    '<label class="field"><span>负责人</span><input data-flow-field="owner" maxlength="100" value="' + esc(draft.owner) + '" placeholder="例如业务面试官"></label>' +
    '<label class="field"><span>跟进日期</span><input type="date" data-flow-field="due" value="' + esc(draft.due) + '"></label>' +
    '<label class="field wide"><span>进展与下一步</span><textarea data-flow-field="note" maxlength="3000" rows="5" placeholder="记录已确认的结论、待核实项和下一步安排，避免填写敏感资料。">' +
    esc(draft.note) + '</textarea></label></div>' +
    '<p class="meta">草稿只保存在本机。写入跟进事项后纳入工作台备份和已配置的同步。</p>' +
    '<div class="form-actions">' + (action ? command('action-detail', action.id, '查看事项 · ' + action.status) : '') +
    (!action || !isDone(action) ? command('lc-flow-task', '', action ? '更新跟进事项' : '创建跟进事项', 'btn primary') : '') + '</div></section>';
  const right = '<aside class="panel"><div class="panel-head"><h2>核对清单</h2>' +
    command('lc-configure', '', '编辑清单', 'link-btn') + '</div>' +
    (items.length ? items.map((item, i) => '<label class="flow-check"><input type="checkbox" data-flow-check="' + i + '"' +
      (draft.done.includes(item) ? ' checked' : '') + '><span>' + esc(item) + '</span></label>').join('') :
      '<p class="meta">在自定义流程里展开本环节的核对清单，每行填一项。</p>') +
    '<p class="scope-note">勾选只记录核对进度，不会推进候选人阶段。</p>' + workflowFooter() + '</aside>';
  return '<div class="lc-grid">' + left + right + '</div>';
}

function updateFlowDraft(field) {
  const {key, draft, items} = flowContext();
  if (field.dataset.flowField) draft[field.dataset.flowField] = field.value;
  else {
    const item = items[Number(field.dataset.flowCheck)];
    draft.done = draft.done.filter(s => s !== item);
    if (field.checked) draft.done.push(item);
  }
  (lcState.flowDrafts ||= {})[key] = draft;
  saveLcState();
}

async function saveFlowAction() {
  const {step, person, key, action, draft, items} = flowContext();
  const role = getRoleTemplate();
  const done = items.filter(s => draft.done.includes(s));
  const note = draft.note.trim();
  const flowChecklist = items.map(s => (done.includes(s) ? '☑ ' : '☐ ') + s).join('\n');
  if (!note && !items.length) return notify('请先填写进展或配置核对清单。');
  if (action && isDone(action)) return notify('请在跟进事项中重新打开已完成的记录。');
  const id = action?.id || 'action-' + crypto.randomUUID();
  const title = [step.label, person?.name || role.name, lcState.track].join(' · ');
  const newFields = {
    title, role: role.name, owner: draft.owner.trim(), due: draft.due, reason: note,
    flowRef: key, flowChecklist, flowDone: done, localEvidence: '全流程招聘 · ' + step.label
  };
  if (action && Object.entries(newFields).every(([k, v]) => JSON.stringify(action[k]) === JSON.stringify(v))) {
    return notify('跟进事项已是最新。');
  }
  const ok = await saveChange(data => {
    const existing = data.actions.find(row => row.flowRef === key);
    if (existing?.id !== action?.id || (existing && isDone(existing))) throw Error('事项已变更，请重新核对。');
    const row = existing || {id, status: '待推进', sources: []};
    Object.assign(row, newFields, {localUpdatedAt: new Date().toISOString()});
    if (!existing) data.actions.push(row);
  }, (action ? '更新' : '创建') + '跟进事项 · ' + title, 'action', id);
  if (ok) {
    if (lcState.flowDrafts) delete lcState.flowDrafts[key];
    saveLcState();
    notify('已写入「跟进事项」');
  }
}
