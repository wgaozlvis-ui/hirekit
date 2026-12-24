'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const root = path.resolve(__dirname, '..');
const outPath = path.join(root, 'docs', 'index.html');
assert.ok(fs.existsSync(path.join(root, 'docs', 'manifest.webmanifest')), 'PWA manifest must exist');
assert.ok(fs.existsSync(path.join(root, 'docs', 'sw.js')), 'PWA service worker must exist');
assert.ok(fs.existsSync(path.join(root, 'docs', 'assets', 'icon.svg')), 'App icon must exist');

// 1. Run build and verify output exists
const buildStdout = execFileSync(process.execPath, [path.join(__dirname, 'build.cjs'), 'docs/index.html'], {encoding: 'utf8'});
const buildMeta = JSON.parse(buildStdout.trim());
assert.ok(fs.existsSync(outPath), 'Built docs/index.html must exist');
assert.ok(buildMeta.bytes > 30000, 'Built HTML should contain embedded assets and presets');
assert.equal(buildMeta.industries, 6, 'Expected 6 industry presets');

function findPlaywright() {
  const candidates = [
    'playwright',
    path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
  ];
  for (const mod of candidates) {
    try { return require(mod); } catch {}
  }
  return null;
}

function findBrowserExecutable() {
  return [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome'
  ].find(p => fs.existsSync(p));
}

(async () => {
  const pw = findPlaywright();
  const executablePath = findBrowserExecutable();
  if (!pw || !executablePath) {
    console.log(JSON.stringify({
      status: 'ok',
      mode: 'build-and-schema-only',
      note: 'Playwright or local Chromium/Edge not found; skipped headless browser E2E checks.',
      build: buildMeta
    }));
    return;
  }

  const browser = await pw.chromium.launch({
    headless: true,
    executablePath,
    args: ['--disable-background-networking', '--no-first-run']
  });

  try {
    const ctx = await browser.newContext({viewport: {width: 1440, height: 1000}, timezoneId: 'Asia/Shanghai', acceptDownloads: true});
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(8000);
    const errors = [];
    pg.on('pageerror', e => errors.push(e.message));

    await pg.goto(pathToFileURL(outPath).href);
    const nav = async id => pg.locator('#nav [data-id="' + id + '"]').click();
    const b = (cmd, id, scope = '#view') => pg.locator(scope + ' [data-cmd="' + cmd + '"]' + (id ? '[data-id="' + id + '"]' : '')).first();
    const dismiss = async () => pg.locator('#dialog .dismiss').click();
    const fill = async (field, v) => pg.locator('#dialog [name="' + field + '"]').fill(v);
    const dialogSubmit = async () => {
      await pg.locator('#dialog [type="submit"]').click();
      await pg.waitForFunction(() => !document.querySelector('#dialog').open);
    };

    // Hero KPI, Funnel & Quick Resume Upload jump render
    await pg.locator('.hero-num strong').waitFor();
    assert.ok(Number(await pg.locator('.hero-num strong').innerText()) > 0);
    assert.equal(await pg.locator('.funnel-step').count(), 5);
    await pg.locator('.quick-bar [data-cmd="lc-jump-screen"]').click();
    assert.match(await pg.locator('#view').innerText(), /直接上传或拖拽简历文件/);
    await pg.locator('#resume-upload').setInputFiles([
      {
        name: '王明哲-Java后端.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('王明哲\n5年Java和Go后端开发经验，熟悉MySQL索引优化、Redis与高并发订单接口，接口P99延迟降低40%，支撑3000 QPS。', 'utf8')
      },
      {
        name: '陈小雨-Java.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# 陈小雨\n1年Java实习经验。', 'utf8')
      }
    ]);
    await pg.locator('.batch-list').waitFor();
    assert.equal(await pg.locator('.batch-row').count(), 2);
    assert.equal(await pg.locator('[data-lc="screen.candidateName"]').inputValue(), '王明哲');
    assert.match(await pg.locator('.lc-grid > aside').innerText(), /40%/);
    if (await pg.locator('[data-cmd="lc-batch-save-all"]').count()) {
      await b('lc-batch-save-all').click();
    }

    // Also test a compressed PDF stream (FlateDecode) + malformed stream to ensure zero hang
    const zlib = require('node:zlib');
    const pdfStream = zlib.deflateSync(Buffer.from('BT (Java MySQL Redis 60% QPS) Tj ET', 'utf8'));
    const fakePdf = Buffer.concat([
      Buffer.from('%PDF-1.4\n1 0 obj\n<< /Length ' + pdfStream.length + ' /Filter /FlateDecode >>\nstream\n'),
      pdfStream,
      Buffer.from('\nendstream\n2 0 obj\nstream\n\x78\x9c\xff\xff\x00badstream\nendstream\n%%EOF')
    ]);
    await pg.locator('#resume-upload').setInputFiles({name: '林远-PDF简历.pdf', mimeType: 'application/pdf', buffer: fakePdf});
    await pg.waitForFunction(() => document.querySelector('[data-lc="screen.candidateName"]')?.value === '林远');
    assert.match(await pg.locator('[data-lc="screen.resumeText"]').inputValue(), /Java MySQL Redis/);

    // Valid PDF with a ToUnicode mapping. No personal resume is embedded.
    const stream = text => '<< /Length ' + text.length + ' >>\nstream\n' + text + '\nendstream';
    const cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Test def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 2 beginbfchar <41> <8BA2> <42> <5355> endbfchar endcmap CMapName currentdict /CMap defineresource pop end end';
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /ToUnicode 6 0 R >>',
      stream('BT /F 12 Tf 20 700 Td <41424142414241424142414241424142414241424142> Tj ET'), stream(cmap)];
    let pdf = '%PDF-1.5\n';
    const offsets = [];
    objs.forEach((obj,i) => { offsets.push(pdf.length); pdf += (i+1) + ' 0 obj\n' + obj + '\nendobj\n'; });
    const xref = pdf.length;
    pdf += 'xref\n0 7\n0000000000 65535 f \n' + offsets.map(n => String(n).padStart(10,'0') + ' 00000 n \n').join('') +
      'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    await pg.locator('#resume-upload').setInputFiles({name:'映射验证.pdf', mimeType:'application/pdf', buffer:Buffer.from(pdf)});
    await pg.waitForFunction(() => document.querySelector('[data-lc="screen.resumeText"]').value.includes('订单订单'));
    await pg.locator('[data-lc="screen.resumeText"]').fill('了解 TypeScript、Java。使用 Redis 做缓存。');
    assert.match(await pg.locator('.lc-grid > aside').innerText(), /仅了解 Java/);

    // Regression test: pathological unclosed parentheses/brackets + newlines in PDF stream must NOT freeze tab
    const evilStream = 'BT\n' + '(\n'.repeat(1200) + '[\n'.repeat(1200) + '(SafeText) Tj\nET';
    const evilPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Length ' + evilStream.length + ' >>\nstream\n' + evilStream + '\nendstream\n%%EOF', 'utf8');
    await pg.locator('#resume-upload').setInputFiles({name: '宋明-复杂PDF.pdf', mimeType: 'application/pdf', buffer: evilPdf});
    await pg.waitForFunction(() => document.querySelector('[data-lc="screen.candidateName"]')?.value === '宋明');

    // Verify AI Copilot Setup & HR Beginner Guide modal (both API and zero-cost Web AI tabs)
    await pg.locator('#ai-top-btn').click();
    await pg.locator('#ai-provider-select').selectOption('deepseek');
    assert.match(await pg.locator('#dialog [name="baseUrl"]').inputValue(), /deepseek\.com/);
    await pg.locator('[data-ai-tab="free"]').click();
    assert.match(await pg.locator('#ai-pane-free').innerText(), /豆包网页版/);
    await dismiss();

    // Navigate all 8 pages
    for (const id of ['lifecycle', 'roles', 'cases', 'actions', 'business', 'report', 'sources']) {
      await nav(id);
      assert.ok((await pg.locator('#view h1').innerText()).length > 0, 'Page heading should render for ' + id);
    }

    // Lifecycle Studio E2E across industries, custom role creation & all 7 steps
    await nav('lifecycle');
    await b('lc-new-role').click();
    await fill('name', '高级前端架构师');
    await fill('keywords', 'React, TypeScript, 性能优化');
    await dialogSubmit();
    assert.match(await pg.locator('#lc-role').innerText(), /高级前端架构师/);

    await b('lc-step', 'intake').click();
    const intake = key => pg.locator('[data-lc="intakeNotes.' + key + '"]');
    const roleId = await pg.locator('#lc-role').inputValue();
    for (const [k,v] of Object.entries({hc:'13', owner:'测试经理', mustHave:'前端测试', bizGoal:'优化页面', first90Days:'完成组件库', niceToHave:'多语言', salaryBand:'待核'})) await intake(k).fill(v);
    await b('lc-create-role').click();
    await pg.waitForFunction(() => JSON.parse(localStorage.getItem('ai-recruiting-workbench.demo.v1')).roles.some(r => r.hc === 13));
    await pg.reload();
    assert.equal(await intake('hc').inputValue(), '13');
    await b('lc-step', 'jd').click();
    assert.match(await pg.locator('#lc-jd-text').inputValue(), /完成组件库/);
    await pg.locator('#lc-jd-text').fill('手工修改的 JD');
    await pg.locator('#lc-industry').selectOption('manufacturing');
    await pg.locator('#lc-industry').selectOption('tech-ai');
    await pg.locator('#lc-role').selectOption(roleId);
    assert.equal(await pg.locator('#lc-jd-text').inputValue(), '手工修改的 JD');
    await pg.locator('#lc-industry').selectOption('manufacturing');
    assert.match(await pg.locator('#view').innerText(), /PIE \/ 制程工艺工程师/);
    await b('lc-step', 'jd').click();
    await pg.locator('#lc-jd-text').fill('招工艺工程师，限男性，30岁以下，仅限985。');
    assert.match(await pg.locator('.audit-box').innerText(), /就业歧视红线/);
    assert.match(await pg.locator('.audit-box').innerText(), /年龄硬限风险/);
    assert.match(await pg.locator('.audit-box').innerText(), /院校歧视风险/);

    await pg.locator('#lc-industry').selectOption('tech-ai');
    await b('lc-step', 'sourcing').click();
    assert.match(await pg.locator('.mono-box').innerText(), /AND/);

    await b('lc-step', 'screen').click();
    await pg.locator('[data-lc="screen.candidateName"]').fill('李知远样本');
    await pg.locator('[data-lc="screen.resumeText"]').fill('精通 Java、MySQL、Redis，负责高并发订单接口优化，性能提升 45%，支撑 2000 QPS。');
    assert.match(await pg.locator('.lc-grid > aside').innerText(), /45%/);
    await b('lc-save-candidate').click();
    await pg.waitForFunction(() => JSON.parse(localStorage.getItem('ai-recruiting-workbench.demo.v1')).cases.some(c => c.name === '李知远样本' && c.stage === '待筛选'));

    await b('lc-step', 'interview').click();
    const guideWait = pg.waitForEvent('download');
    await b('lc-export-interview-md').click();
    const guideDl = await guideWait;
    assert.match(guideDl.suggestedFilename(), /\.md$/);

    await b('lc-step', 'notes').click();
    await pg.locator('[data-lc="notes.transcript"]').fill('候选人介绍订单项目背景与瓶颈目标，我设计了乐观锁并重构补偿任务，异常单下降 80%，但手头有竞品 offer。');
    assert.match(await pg.locator('.lc-grid > aside').innerText(), /STAR 4\/4/);
    assert.match(await pg.locator('.lc-grid > aside').innerText(), /竞品\/薪资博弈/);

    await pg.locator('[data-lc="notes.transcript"]').fill('S 情境：订单异常\nT 任务：止损\nA 行动：回滚\nR 结果：恢复');
    assert.match(await pg.locator('.lc-grid > aside').innerText(), /STAR 4\/4/);
    await pg.locator('[data-lc="notes.transcript"]').fill('S 情境：\nT 任务：\nA 行动：\nR 结果：');
    assert.match(await pg.locator('.lc-grid > aside').innerText(), /STAR 0\/4/);
    await b('lc-step', 'offer').click();
    assert.match(await pg.locator('.comp-summary').innerText(), /\+/);
    // Test Labor Contract Law probation compliance checker (1 year contract + 6 months probation => violation)
    await pg.locator('[data-lc="offer.contractYears"]').fill('1');
    await pg.locator('[data-lc="offer.probationMonths"]').fill('6');
    assert.match(await pg.locator('.audit-box').innerText(), /试用期超限/);
    await pg.locator('[data-lc="offer.probationMonths"]').fill('2');
    assert.match(await pg.locator('.audit-box').innerText(), /符合劳动法/);
    await b('lc-add-onboarding-action').click();

    // Verify Kanban board + one-click advance + CSV export/import dedup
    await nav('cases');
    await b('case-mode', 'kanban').click();
    assert.equal(await pg.locator('.kb-col').count(), 5);
    await pg.locator('[data-cmd="case-advance"]').first().click();
    await b('case-mode', 'table').click();

    const csvWait = pg.waitForEvent('download');
    await b('csv-export').click();
    const csvPath = await (await csvWait).path();
    assert.match(fs.readFileSync(csvPath, 'utf8'), /候选人姓名/);
    const sampleCsv = '\uFEFF候选人姓名,招聘类型,应聘岗位,当前阶段,进展日期,跟进日,下一步,进展记录\n赵凌云CSV,社招,后端开发,一面通过,2026-12-10,2026-12-12,约二面,CSV批量导入测试\n';
    await pg.locator('#csv-upload').setInputFiles({name: 'batch.csv', mimeType: 'text/csv', buffer: Buffer.from(sampleCsv, 'utf8')});
    const readState = () => pg.evaluate(() => JSON.parse(localStorage.getItem('ai-recruiting-workbench.demo.v1')));
    await pg.waitForFunction(() => document.body.innerText.includes('赵凌云CSV'));
    const imported = await readState();
    await pg.locator('#csv-upload').setInputFiles({name: 'batch.csv', mimeType: 'text/csv', buffer: Buffer.from(sampleCsv)});
    await pg.waitForFunction(() => document.body.innerText.includes('没有可更新的进展'));
    assert.deepEqual(await readState(), imported);
    const crossTrack = sampleCsv.replace('社招', '校招').replace('一面通过', '复试未通过');
    await pg.locator('#csv-upload').setInputFiles({name:'campus.csv', mimeType:'text/csv', buffer:Buffer.from(crossTrack)});
    await pg.waitForFunction(() => JSON.parse(localStorage.getItem('ai-recruiting-workbench.demo.v1')).cases.filter(c => c.name === '赵凌云CSV').length === 2);
    const pair = (await readState()).cases.filter(c => c.name === '赵凌云CSV');
    assert.equal(pair.find(c => c.track === '校招').stage, '已淘汰');
    assert.equal(pair.find(c => c.track === '社招').stage, '一面通过');
    await pg.locator('[data-search]').fill('赵凌云CSV');
    assert.equal(await pg.locator('#view tbody tr').count(), 2);

    // Verify candidate detail quick actions: nudge, jump to notes, delete with confirm
    await pg.locator('#view tbody tr [data-cmd="case-detail"]').first().click();
    await b('case-nudge', '', '#dialog').click();
    await b('case-to-notes', '', '#dialog').click();
    assert.equal(await pg.locator('[data-lc="notes.candidateName"]').inputValue(), '赵凌云CSV');

    await nav('cases');
    await pg.locator('[data-search]').fill('赵凌云CSV');
    await pg.locator('#view tbody tr [data-cmd="case-detail"]').first().click();
    await b('case-delete', '', '#dialog').click();
    await b('case-delete-confirm', '', '#dialog').click();
    await pg.waitForFunction(() => !document.querySelector('#dialog').open);
    assert.equal(await pg.locator('#view tbody tr [data-cmd="case-detail"]').count(), 1);
    assert.equal((await readState()).cases.filter(c => c.name === '赵凌云CSV').length, 1);
    await pg.locator('[data-search]').fill('');

    // Verify Home SLA alert card -> filtered Candidates -> clear SLA filter
    await nav('home');
    if (await pg.locator('[data-cmd="cases-sla"]').count()) {
      await pg.locator('[data-cmd="cases-sla"]').first().click();
      await b('cases-sla-clear').waitFor();
      await b('cases-sla-clear').click();
    }

    // Test Feishu Hire exported CSV auto-detection & stage normalization ("Offer 沟通" -> "Offer 已发")
    const feishuCsv = '\uFEFF候选人姓名,投递职位,招聘阶段,投递渠道,最新进展时间\n吴思哲飞书,AI应用工程师,Offer 沟通,社招内推,2026/12/15\n';
    await pg.locator('#csv-upload').setInputFiles({name: 'feishu_export.csv', mimeType: 'text/csv', buffer: Buffer.from(feishuCsv, 'utf8')});
    await pg.waitForFunction(() => JSON.parse(localStorage.getItem('ai-recruiting-workbench.demo.v1')).cases.some(c => c.name === '吴思哲飞书'));
    await pg.locator('[data-search]').fill('吴思哲飞书');
    assert.equal(await pg.locator('#view tbody tr').count(), 1);
    assert.match(await pg.locator('#view tbody').innerText(), /Offer 已发/);
    await pg.locator('[data-search]').fill('');

    // Verify saved candidate from screening exists in cases
    await pg.locator('[data-search]').fill('李知远样本');
    assert.equal(await pg.locator('#view tbody tr').count(), 1);
    await pg.locator('[data-search]').fill('');

    // Verify zero-code workspace customization modal
    await pg.locator('.side-foot').click();
    await fill('org', '自定义测试企业');
    await fill('ownerName', '测试负责人');
    await fill('businessDate', '2026-12-10');
    await fill('target0', '6');
    await dialogSubmit();
    assert.equal(await pg.locator('#brand-org').innerText(), '自定义测试企业');

    const personal = await readState();
    assert.ok(personal.personal);
    assert.equal(personal.roles.filter(r => r.templateId === roleId).length, 1);
    assert.equal(personal.roles.find(r => r.templateId === roleId).hc, 13);
    assert.equal(personal.roles.find(r => r.key === 'campusDev').target, 6);
    assert.ok(personal.cases.some(c => c.name === '李知远样本'));
    assert.equal(personal.cases.length, personal.cases.filter(c => c.localUpdatedAt).length);
    // Verify GitHub Gist Cloud Sync (mocked GitHub API)
    let mockGistContent = '';
    await pg.route('https://api.github.com/gists**', async route => {
      const req = route.request();
      if (req.method() === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        mockGistContent = body.files['ai-recruiting-workbench-sync.json'].content;
        await route.fulfill({status: 201, contentType: 'application/json', body: JSON.stringify({id: 'mock-gist-123'})});
      } else if (req.method() === 'PATCH') {
        const body = JSON.parse(req.postData() || '{}');
        mockGistContent = body.files['ai-recruiting-workbench-sync.json'].content;
        await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({id: 'mock-gist-123'})});
      } else if (req.url().includes('/gists/mock-gist-123')) {
        await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({id: 'mock-gist-123', files: {'ai-recruiting-workbench-sync.json': {content: mockGistContent}}})});
      } else {
        await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify([{id: 'mock-gist-123', files: {'ai-recruiting-workbench-sync.json': {}}}])});
      }
    });
    await pg.locator('#save-status').click();
    await fill('token', 'ghp_mock_test_token');
    await pg.locator('#cloud-sync-form [type="submit"]').click();
    await pg.waitForFunction(() => !document.querySelector('#dialog').open);
    assert.match(mockGistContent, /自定义测试企业/);
    assert.match(await pg.locator('#save-status-text').innerText(), /已云同步/);
    await pg.unroute('https://api.github.com/gists**');

    // Verify standalone offline HTML export (TiddlyWiki-style self-contained snapshot)
    await nav('sources');
    const htmlWait = pg.waitForEvent('download');
    await b('export-html').click();
    const htmlDl = await htmlWait;
    assert.match(htmlDl.suggestedFilename(), /\.html$/);
    assert.match(fs.readFileSync(await htmlDl.path(), 'utf8'), /自定义测试企业/);

    // Candidate create, reload persistence, edit & audit history
    await nav('cases');
    await b('case-new').click();
    await fill('name', '测试候选人甲');
    await pg.selectOption('#dialog [name=track]', '校招');
    await fill('role', '测试开发工程师');
    await fill('next', '确认复试时间');
    await fill('localEvidence', '自动化 E2E 校验');
    await dialogSubmit();

    await pg.reload();
    await nav('cases');
    await pg.locator('[data-search]').fill('测试候选人甲');
    assert.equal(await pg.locator('#view tbody tr').count(), 1);
    await b('case-detail').click();
    await b('case-edit', null, '#dialog').click();
    await pg.selectOption('#dialog [name=stage]', '复试待反馈');
    await fill('localEvidence', '更新阶段验证变更日志');
    await dialogSubmit();
    await b('case-detail').click();
    assert.match(await pg.locator('#dialog').innerText(), /变更记录/);
    await dismiss();

    // Actions toggle complete
    await nav('actions');
    await b('action-toggle').click();
    await fill('localEvidence', 'E2E 完成闭环验证');
    await dialogSubmit();
    await b('tab', '已完成').click();
    assert.ok((await pg.locator('#view .list-row').count()) >= 1);

    // Business modal
    await nav('business');
    await b('biz-detail').click();
    assert.match(await pg.locator('#dialog').innerText(), /建议面试题/);
    await dismiss();

    // Structured job catalog should open without AI and load a role template.
    await nav('roles');
    await b('job-catalog-open').click();
    assert.match(await pg.locator('#dialog').innerText(), /岗位信息数据库/);
    assert.match(await pg.locator('#dialog').innerText(), /8-15K/);
    await pg.locator('#job-catalog-search').fill('Java');
    assert.ok(await pg.locator('#job-catalog-body .catalog-card').count() >= 1);
    await b('job-catalog-use', null, '#dialog').first().click();
    await pg.waitForFunction(() => location.hash === '#lifecycle');
    assert.match(await pg.locator('#lc-role').innerText(), /后端/);

    // Weekly report reconcile + TXT & Markdown export
    await nav('report');
    assert.equal(await pg.locator('#report-week').inputValue(), '2026-12-07');
    assert.match(await pg.locator('#report-preview').innerText(), /测试负责人招聘周报/);
    const reportText = await pg.locator('#report-preview').innerText();
    assert.match(reportText, /赵凌云CSV/);
    assert.doesNotMatch(reportText, /吴思哲飞书/);
    await b('report-check', 'campusDev').click();
    await fill('issued', '3');
    await fill('signed', '2');
    await fill('hired', '1');
    await fill('evidence', '自动化核对记录');
    await dialogSubmit();
    await pg.locator('#report-week').selectOption({index: 0});
    assert.match(await pg.locator('#report-preview').innerText(), /自动化核对记录/);

    const txtWait = pg.waitForEvent('download');
    await b('report-export').click();
    assert.match((await txtWait).suggestedFilename(), /\.txt$/);

    const mdWait = pg.waitForEvent('download');
    await b('report-export-md').click();
    const mdDl = await mdWait;
    assert.match(mdDl.suggestedFilename(), /\.md$/);
    assert.match(fs.readFileSync(await mdDl.path(), 'utf8'), /^# 测试负责人招聘周报/);

    // Backup export, restore & industry workspace switch
    await nav('sources');
    const bkWait = pg.waitForEvent('download');
    await b('export').click();
    const bkPath = await (await bkWait).path();
    const bkJson = JSON.parse(fs.readFileSync(bkPath, 'utf8'));
    assert.ok(bkJson.state.history.length >= 5);

    await pg.locator('#upload').setInputFiles({name: 'backup.json', mimeType: 'application/json', buffer: fs.readFileSync(bkPath)});
    await b('restore-confirm', null, '#dialog').click();
    await pg.waitForFunction(() => !document.querySelector('#dialog').open);

    await b('workspace-industry', 'manufacturing').click();
    await b('workspace-industry-confirm', 'manufacturing', '#dialog').click();
    await pg.waitForFunction(() => !document.querySelector('#dialog').open);
    assert.match(await pg.locator('#brand-org').innerText(), /精工智造/);

    // Verify clean-slate start for new users
    await b('start-clean-open').click();
    await fill('org', '真实启动公司');
    await fill('ownerName', '陈敏');
    await dialogSubmit();
    assert.equal(await pg.locator('#brand-org').innerText(), '真实启动公司');
    await nav('cases');
    assert.match(await pg.locator('#view').innerText(), /工作台共 0 人/);

    await nav('lifecycle');
    await b('lc-step', 'intake').click();
    assert.doesNotMatch(await intake('bizGoal').inputValue(), /优化页面/);
    await b('lc-ai-run').click();
    if (await pg.locator('#dialog').isVisible()) {
      assert.match(await pg.locator('#dialog').innerText(), /未发送任何数据/);
      await dismiss();
    } else {
      assert.match(await pg.locator('#view').innerText(), /岗位库直出|岗位库已生成/);
    }
    await b('lc-clear-person').click();
    await b('lc-clear-confirm', null, '#dialog').click();
    await b('lc-step', 'screen').click();
    assert.equal(await pg.locator('.score-big').innerText(), '—');
    assert.equal(await pg.locator('[data-cmd="lc-save-candidate"]').count(), 0);

    // Interview analysis board. Each mode stores source text locally and uses rule-based analysis by default.
    await nav('interviews');
    assert.match(await pg.locator('#view').innerText(), /我的面试复盘/);
    await b('interview-new', 'self').click();
    await fill('subject', '测试招聘 BP');
    await fill('role', 'AI 应用工程师');
    await fill('transcript', 'S 情境：项目上线前出现延迟\nT 任务：定位问题\nA 行动：我排查日志并优化缓存\nR 结果：延迟下降 40%');
    await dialogSubmit();
    assert.equal(await pg.locator('.interview-card').count(), 1);
    await b('interview-analyze').click();
    assert.match(await pg.locator('#dialog').innerText(), /STAR 4\/4|量化结果/);
    await dismiss();

    await b('interview-new', 'interviewer').click();
    await fill('subject', '测试面试官');
    await fill('role', 'AI 应用工程师');
    await fill('transcript', '请讲一个你亲自负责的项目？\n具体你做了什么？\n结果数据是什么？\n如果重来你会怎么验证？');
    await dialogSubmit();
    await b('interview-tab', 'interviewer').click();
    assert.equal(await pg.locator('.interview-card').count(), 1);
    await b('interview-analyze').click();
    assert.match(await pg.locator('#dialog').innerText(), /开放式|证据追问/);
    await dismiss();

    await b('interview-new', 'colleague').click();
    await fill('subject', '同事历史案例甲');
    await fill('role', 'AI全栈工程师（电商/交易/订单优先）');
    const interviewPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Length 43 >>\nstream\nBT (Java MySQL Redis 订单接口 35%) Tj ET\nendstream\n%%EOF', 'utf8');
    await pg.locator('#interview-resume-upload').setInputFiles({name: '同事案例甲-简历.pdf', mimeType: 'application/pdf', buffer: interviewPdf});
    await pg.waitForTimeout(500);
    assert.match(await pg.locator('#dialog [name="resumeText"]').inputValue(), /Java/);
    assert.match(await pg.locator('#interview-resume-file').innerText(), /同事案例甲-简历\.pdf/);
    await fill('transcript', 'S 情境：订单接口超时\nT 任务：完成稳定性治理\nA 行动：我设计幂等和重试\nR 结果：错误率下降 35%');
    await pg.locator('#dialog [name=privacy]').selectOption('已脱敏');
    await dialogSubmit();
    await b('interview-tab', 'colleague').click();
    assert.equal(await pg.locator('.interview-card').count(), 1);
    await b('interview-analyze').click();
    assert.match(await pg.locator('#dialog').innerText(), /简历与岗位库|岗位关键词/);
    await dismiss();
    await pg.route('https://mock-ai.local/v1/chat/completions', async route => {
      await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({choices: [{message: {content: 'AI 模拟分析：证据充分，建议补问订单接口的压测边界。'}}]})});
    });
    await pg.evaluate(() => localStorage.setItem('hirekit_ai_config', JSON.stringify({provider: 'custom', baseUrl: 'https://mock-ai.local/v1', model: 'mock-recruiter', apiKey: ''})));
    await b('interview-analyze').first().click();
    await b('interview-ai', undefined, '#dialog').click();
    await pg.waitForFunction(() => document.querySelector('#dialog').innerText.includes('AI 模拟分析'));
    const aiInterviewState = await pg.evaluate(() => JSON.parse(localStorage.getItem('ai-recruiting-workbench.demo.v1')));
    assert.match(aiInterviewState.interviewReviews.find(r => r.kind === 'colleague').aiAnalysis, /AI 模拟分析/);
    await dismiss();
    await nav('sources');
    assert.match(await pg.locator('#view').innerText(), /飞书招聘接入/);
    await b('feishu-guide').click();
    assert.match(await pg.locator('#dialog').innerText(), /hire:job:readonly|OpenAPI/);
    await dismiss();
    const interviewState = await pg.evaluate(() => JSON.parse(localStorage.getItem('ai-recruiting-workbench.demo.v1')));
    assert.equal(interviewState.interviewReviews.length, 3);

    await require('./verify-workflows.cjs')(browser, outPath);

    // Mobile horizontal overflow check on all 9 pages
    const mobile = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, timezoneId: 'Asia/Shanghai'});
    const mp = await mobile.newPage();
    await mp.goto(pathToFileURL(outPath).href);
    for (const h of ['home', 'lifecycle', 'roles', 'cases', 'actions', 'interviews', 'business', 'report', 'sources']) {
      await mp.evaluate(p => navigate(p), h);
      const wide = await mp.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(wide, false, 'Mobile horizontal overflow on ' + h);
    }

    assert.deepEqual(errors, [], 'Unexpected browser page errors: ' + errors.join('; '));
    console.log(JSON.stringify({
      status: 'ok',
      mode: 'full-e2e',
      checks: [
        'build', 'funnel', 'navigation-9-pages', 'lifecycle-7-steps',
        'workflow-editor', 'workflow-templates', 'workflow-scope', 'workflow-actions', 'workflow-restore', 'workflow-mobile',
        'jd-live-compliance-audit', 'resume-keyword-match-save', 'pdf-unicode', 'skill-evidence',
        'interview-scorecard-export', 'transcript-star-analyzer',
        'offer-comp-calculator', 'industry-workspace-switch',
        'case-persist-history', 'personal-targets', 'csv-reimport', 'cross-track-dedup', 'intake-drafts', 'offline-prompts', 'interview-analysis-self-interviewer-colleague', 'interview-pdf-upload-ai', 'feishu-integration-panel', 'report-txt-md-export', 'backup-restore', 'mobile-no-overflow'
      ],
      build: buildMeta
    }));
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
