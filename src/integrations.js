function feishuImportSummary() {
  const candidates = (ds.cases || []).filter(row => row.sourceSystem === 'feishu-hire' || /飞书/.test((row.localEvidence || '') + (row.notes || '') + (row.channel || '')));
  const history = (ds.history || []).filter(row => /飞书/.test((row.summary || '') + (row.id || '')));
  const latest = history.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))[0];
  return {candidates, latest};
}

function feishuIntegrationPanel() {
  const sync = feishuImportSummary();
  const aiReady = typeof isAiReady === 'function' && isAiReady();
  const syncText = sync.latest ? '最近一次本地同步：' + (sync.latest.date || '日期待补') + '，' + sync.latest.summary : '尚未记录飞书招聘同步';
  return '<section class="panel stack"><div class="split-line"><div><h2>飞书招聘接入</h2><p class="muted compact">候选人、岗位和招聘阶段可从飞书招聘 CSV 导入，也可用只读 OpenAPI 适配器定时生成同步文件。浏览器不会保存 App Secret。</p></div>' +
    '<div class="hgap">' + command('feishu-import-csv', '', '导入飞书招聘 CSV', 'btn primary') + command('feishu-guide', '', 'OpenAPI 配置说明', 'btn') + command('feishu-report', '', '去推送飞书群周报', 'btn') + '</div></div>' +
    '<p class="meta">' + esc(syncText) + ' · 当前识别到 ' + sync.candidates.length + ' 条飞书候选人记录</p>' +
    '<div class="feishu-grid"><div><strong>CSV 即时接入</strong><p>导出飞书招聘候选人明细后直接上传。自动识别投递职位、招聘阶段、投递渠道、招聘类型、面试官和日期，并按姓名 + 岗位 + 招聘类型去重。</p></div><div><strong>OpenAPI 只读同步</strong><p>使用 adapters/feishu-hire.mjs 拉取职位与投递，生成工作台 JSON。App ID、Secret 只放在本机环境变量。</p></div><div><strong>AI 协同</strong><p>' + (aiReady ? 'AI 已连接，面试分析和全流程工具可以调用当前模型。' : 'AI 尚未连接，当前可用本地规则和脱敏 Prompt。') + '</p></div></div></section>';
}

function aiIntegrationPanel() {
  const ready = typeof isAiReady === 'function' && isAiReady();
  return '<section class="panel stack"><div class="split-line"><div><h2>AI 招聘助手</h2><p class="muted compact">全流程步骤、简历初筛、面试分析和周报均使用同一套本机 AI 配置。未配置时继续使用岗位库与本地规则，不会静默上传材料。</p></div><div class="hgap">' + command('ai-setup', 'api', ready ? '🤖 已连接 · 管理 AI' : '🤖 配置 AI 助手', ready ? 'btn' : 'btn primary') + command('ai-setup', 'free', '查看零成本用法', 'btn') + '</div></div><div class="meta">' + esc(ready ? aiStatusLabel() + ' · API Key 仅存当前浏览器' : '未连接 API · 可复制脱敏 Prompt 到网页 AI') + '</div></section>';
}

function openFeishuGuideDialog() {
  const commandText = '$env:FEISHU_APP_ID = "cli_xxx"\n$env:FEISHU_APP_SECRET = "只在本机环境变量中填写"\nnode adapters/feishu-hire.mjs --out feishu-workbench-sync.json';
  openDialog('飞书招聘 OpenAPI 接入', '<p class="muted compact">推荐使用只读权限和本地脚本，不把飞书密钥写入浏览器、源码或 GitHub。</p>' +
    '<dl class="detail-grid"><dt>只读权限</dt><dd>hire:job:readonly、hire:application:readonly、hire:talent:readonly</dd><dt>同步范围</dt><dd>职位、投递、招聘阶段、招聘类型、负责人和更新时间</dd><dt>导入工作台</dt><dd>脚本生成 JSON 后，在「资料与备份」中使用本地文件载入。没有 OpenAPI 权限时，直接从飞书招聘导出 CSV 并点击「导入飞书招聘 CSV」。</dd></dl>' +
    '<pre class="mono-box" id="feishu-command-box">' + esc(commandText) + '</pre><div class="form-actions">' + command('feishu-copy-command', '', '复制 PowerShell 命令', 'btn primary') + command('close', '', '关闭', 'btn') + '</div>');
}

function feishuEvent(cmd) {
  if (!cmd.startsWith('feishu-')) return false;
  if (cmd === 'feishu-import-csv') { document.querySelector('#csv-upload')?.click(); return true; }
  if (cmd === 'feishu-guide') { openFeishuGuideDialog(); return true; }
  if (cmd === 'feishu-report') { navigate('report'); return true; }
  if (cmd === 'feishu-copy-command') {
    void copyText('$env:FEISHU_APP_ID = "cli_xxx"\n$env:FEISHU_APP_SECRET = "请在本机填写"\nnode adapters/feishu-hire.mjs --out feishu-workbench-sync.json', '已复制飞书招聘同步命令');
    return true;
  }
  return true;
}
