'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const root = path.resolve(__dirname, '..');
const outPath = path.join(root, 'docs', 'index.html');
const assetsDir = path.join(root, 'docs', 'assets');
fs.mkdirSync(assetsDir, {recursive: true});

function findPlaywright() {
  for (const mod of [
    'playwright',
    path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
  ]) {
    try { return require(mod); } catch {}
  }
  throw new Error('Playwright not found');
}

function findBrowserExecutable() {
  return [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'
  ].find(p => fs.existsSync(p));
}

(async () => {
  const pw = findPlaywright();
  const executablePath = findBrowserExecutable();
  const browser = await pw.chromium.launch({
    headless: true,
    executablePath,
    args: ['--disable-background-networking', '--no-first-run']
  });

  try {
    // 0. Render 192px and 512px PNG app icons from docs/assets/icon.svg
    const iconSvg = fs.readFileSync(path.join(assetsDir, 'icon.svg'), 'utf8');
    for (const size of [192, 512]) {
      const iCtx = await browser.newContext({viewport: {width: size, height: size}, deviceScaleFactor: 1});
      const iPg = await iCtx.newPage();
      await iPg.setContent('<!doctype html><body style="margin:0;background:transparent;overflow:hidden">' + iconSvg.replace('<svg ', '<svg width="' + size + '" height="' + size + '" ') + '</body>');
      await iPg.screenshot({path: path.join(assetsDir, 'icon-' + size + '.png'), omitBackground: true});
      await iCtx.close();
    }

    const ctx = await browser.newContext({
      viewport: {width: 1440, height: 920},
      deviceScaleFactor: 2,
      timezoneId: 'Asia/Shanghai'
    });
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(10000);
    await pg.goto(pathToFileURL(outPath).href);
    await pg.locator('.hero-num strong').waitFor();

    // 1. Home dashboard overview
    await pg.screenshot({path: path.join(assetsDir, 'preview-home.png')});

    // 2. Lifecycle Studio - Multi-industry + JD Generator & Live Compliance Audit
    await pg.locator('#nav [data-id="lifecycle"]').click();
    await pg.locator('.stepper [data-cmd="lc-step"][data-id="jd"]').click();
    await pg.locator('#lc-jd-text').waitFor();
    await pg.screenshot({path: path.join(assetsDir, 'preview-lifecycle-jd.png')});

    await pg.locator('.flow-config').click();
    await pg.locator('#flow-template').selectOption({label: '校招批次'});
    await pg.locator('[data-flow="apply"]').click();
    await pg.locator('#dialog').screenshot({path: path.join(assetsDir, 'preview-workflow.png')});
    await pg.keyboard.press('Escape');

    // 3. Lifecycle Studio - Resume Screening & Keyword Match + 4D Scorecard
    await pg.locator('.stepper [data-cmd="lc-step"][data-id="screen"]').click();
    await pg.locator('[data-lc="screen.candidateName"]').fill('陈知行（示例）');
    await pg.locator('[data-lc="screen.resumeText"]').fill(
      '4年Java与Go后端开发经验，主导电商高并发订单状态机与分布式锁改造，通过MySQL索引优化与Redis缓存治理将核心下单接口P99延迟从420ms降至85ms，峰值支撑3200 QPS。业余维护开源AI Agent与RAG评测脚本，线上异常率下降65%。'
    );
    await pg.locator('[data-lc="screen.hardScore"]').evaluate(el => { el.value = '23'; el.dispatchEvent(new Event('input', {bubbles: true})); });
    await pg.locator('[data-lc="screen.fitScore"]').evaluate(el => { el.value = '27'; el.dispatchEvent(new Event('input', {bubbles: true})); });
    await pg.locator('[data-lc="screen.evidenceScore"]').evaluate(el => { el.value = '26'; el.dispatchEvent(new Event('input', {bubbles: true})); });
    await pg.locator('[data-lc="screen.riskScore"]').evaluate(el => { el.value = '13'; el.dispatchEvent(new Event('input', {bubbles: true})); });
    await pg.screenshot({path: path.join(assetsDir, 'preview-lifecycle-screen.png')});

    // 4. Candidate Kanban Board with SLA Alerts
    await pg.locator('#nav [data-id="cases"]').click();
    await pg.locator('[data-cmd="case-mode"][data-id="kanban"]').click();
    await pg.locator('.kanban').waitFor();
    await pg.screenshot({path: path.join(assetsDir, 'preview-kanban.png')});

    // 5. Weekly Report & Reconciliation
    await pg.locator('#nav [data-id="report"]').click();
    await pg.locator('#report-preview').waitFor();
    await pg.screenshot({path: path.join(assetsDir, 'preview-report.png')});

    console.log(JSON.stringify({
      status: 'ok',
      screenshots: [
        'docs/assets/preview-home.png',
        'docs/assets/preview-lifecycle-jd.png',
        'docs/assets/preview-workflow.png',
        'docs/assets/preview-lifecycle-screen.png',
        'docs/assets/preview-kanban.png',
        'docs/assets/preview-report.png'
      ]
    }));
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
