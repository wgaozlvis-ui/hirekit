'use strict';
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');

module.exports = async function verifyWorkflows(browser, htmlPath) {
  const context = await browser.newContext({viewport: {width: 1360, height: 940}});
  const pg = await context.newPage();
  pg.setDefaultTimeout(5000);
  const errors = [];
  pg.on('pageerror', e => errors.push(e.message));
  const locator = selector => pg.locator(selector);
  const designer = () => locator('.flow-config').click();
  const rows = locator('.flow-row');
  const tools = locator('.stepper button');
  const edit = (cmd, scope = pg) => scope.locator('[data-flow="' + cmd + '"]').click();
  const names = () => locator('.stepper strong').allTextContents();
  const active = () => locator('.stepper .active strong').textContent();
  const save = async () => {
    await edit('save');
    await locator('#dialog').waitFor({state: 'hidden'});
  };
  const moveTo = id => locator('.stepper [data-id="' + id + '"]').click();
  const data = () => pg.evaluate(() => ds);
  try {
    await pg.goto(pathToFileURL(htmlPath).href + '#lifecycle');
    const initial = await names();
    const original = await data();
    assert.equal(initial.length, 7);
    await moveTo('jd');
    await locator('#lc-jd-text').fill('保留的手写 JD');
    await designer();
    await edit('remove', rows.nth(1));
    await edit('down', rows.first());
    await rows.first().locator('input').fill('定向寻访');
    await edit('add');
    await rows.last().locator('input').fill('   ');
    await edit('save');
    assert.match(await locator('#flow-error').innerText(), /名称/);
    await rows.last().locator('input').fill('定向寻访');
    await edit('save');
    assert.match(await locator('#flow-error').innerText(), /同名/);
    await rows.last().locator('input').fill('实操 <复核>');
    await rows.last().locator('textarea').fill('统一题目\n回收评分\n统一题目');
    await edit('up', rows.last());
    await save();
    const changed = ['定向寻访', initial[0], ...initial.slice(3, 6), '实操 <复核>', initial[6]];
    assert.deepEqual(await names(), changed);
    assert.equal(await active(), changed[0]);
    await pg.reload();
    assert.deepEqual(await names(), changed);
    await locator('.flow-footer .primary').click();
    assert.equal(await active(), initial[0]);
    await locator('.flow-footer button').first().click();
    assert.equal(await active(), '定向寻访');
    await tools.nth(5).click();
    assert.equal(await locator('.flow-check').count(), 2);
    const note = locator('[data-flow-field=note]');
    await note.fill('岗位统一说明');
    await locator('#flow-person').selectOption({index: 1});
    assert.equal(await note.inputValue(), '');
    await note.fill('待核实模拟任务');
    await locator('[data-flow-field=owner]').fill('业务面试官');
    await locator('[data-flow-field=due]').fill('2030-01-01');
    await locator('[data-flow-check="0"]').check();
    await pg.reload();
    assert.equal(await note.inputValue(), '待核实模拟任务');
    assert.ok(await locator('[data-flow-check="0"]').isChecked());
    const task = locator('[data-cmd=lc-flow-task]');
    await task.click();
    await locator('.flow-record + p + div [data-cmd=action-detail]').waitFor();
    await task.click();
    await note.fill('核实完成');
    await task.click();
    await pg.waitForFunction(() => ds.actions.some(a => a.reason === '核实完成'));
    const saved = await data();
    assert.deepEqual(saved.cases, original.cases);
    assert.equal(saved.actions.length, original.actions.length + 1);
    assert.equal(saved.actions.at(-1).flowChecklist, '☑ 统一题目\n☐ 回收评分');
    await locator('#flow-person').selectOption({index: 0});
    assert.equal(await note.inputValue(), '岗位统一说明');

    // Role and track isolation. Copy only the plan, never the user's checklist progress.
    await locator('#lc-track').selectOption('校招');
    assert.deepEqual(await names(), initial);
    await designer();
    await locator('#flow-template').selectOption({index: 9});
    await edit('apply');
    await save();
    assert.deepEqual(await names(), changed);
    await tools.nth(5).click();
    assert.equal(await note.inputValue(), '');
    await locator('#lc-role').selectOption({index: 1});
    assert.deepEqual(await names(), initial);
    await locator('#lc-role').selectOption({index: 0});
    await locator('#lc-track').selectOption('校社招均可');
    assert.deepEqual(await names(), changed);
    await designer();
    await edit('restore');
    await save();
    await moveTo('jd');
    assert.equal(await locator('#lc-jd-text').inputValue(), '保留的手写 JD');
    assert.equal(await locator('.flow-footer [data-id=report]').count(), 1);

    // Saving a template, undo/cancel, restoring defaults, and using a hidden quick tool.
    await designer();
    await edit('reset');
    await edit('undo');
    assert.equal(await rows.count(), 8);
    await pg.keyboard.press('Escape');
    assert.equal((await names()).length, 8);
    await designer();
    await edit('reset');
    for (let i = 0; i < 6; i++) await edit('remove', rows.last());
    assert.ok(await rows.first().locator('[data-flow=remove]').isDisabled());
    await save();
    await locator('.quick-bar [data-cmd=lc-jump-screen]').click();
    assert.equal(await locator('[data-lc="screen.candidateName"]').count(), 1);
    assert.equal((await names()).length, 1);
    await locator('.flow-footer .primary').click();
    assert.equal(await active(), initial[0]);
    await designer();
    await edit('reset');
    await save();
    assert.deepEqual(await names(), initial);
    await designer();
    await rows.first().locator('.flow-grip').dragTo(rows.nth(2).locator('.flow-grip'));
    assert.equal(await rows.nth(2).locator('input').inputValue(), initial[0]);
    await edit('undo');

    for (let i = 0; i < 9; i++) {
      await locator('#flow-template').selectOption({index: i});
      await edit('apply');
      await save();
      assert.equal(await locator('.stepper .active').count(), 1);
      assert.equal(await pg.evaluate(() => validState(ds)), true);
      await designer();
    }
    await pg.keyboard.press('Escape');
    const beforeBackup = await names();

    // Export into an isolated profile. A local, unsaved memo must not leave with the plan.
    await tools.last().click();
    await note.fill('仅限本机的草稿');
    const download = pg.waitForEvent('download');
    await pg.evaluate(() => exportStandaloneHtml());
    const offline = await (await download).path();
    const source = require('node:fs').readFileSync(offline, 'utf8');
    assert.ok(!source.includes('仅限本机的草稿'));
    const fresh = await browser.newPage();
    await fresh.setContent(source);
    await fresh.evaluate(() => navigate('lifecycle', false));
    assert.deepEqual(await fresh.locator('.stepper strong').allTextContents(), beforeBackup);
    await fresh.close();

    // Exercise the optional sync payload without contacting GitHub.
    await pg.route('https://api.github.com/gists/**', route => route.fulfill({json: {id: 'mock'}}));
    const sent = pg.waitForRequest('https://api.github.com/gists/mock');
    await pg.evaluate(async () => {
      saveCloudConfig({token: 'mock', gistId: 'mock', autoPush: false});
      await pushToCloudGist({silent: true});
      localStorage.removeItem(CLOUD_KEY);
    });
    const payload = JSON.parse(Object.values((await sent).postDataJSON().files)[0].content);
    assert.deepEqual(payload.state.workflows, (await data()).workflows);
    assert.ok(!('flowDrafts' in payload.lifecycle));
    assert.ok(!('flowPerson' in payload.lifecycle));
    const backup = await pg.evaluate(() => ({format: STORE, state: ds}));
    const importState = async value => {
      await locator('#upload').setInputFiles({name: 'sample.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value))});
      await locator('#dialog [data-cmd=restore-confirm]').click();
      await locator('#dialog').waitFor({state: 'hidden'});
    };
    await importState({format: backup.format, state: original});
    assert.deepEqual(await names(), initial);
    await importState(backup);
    assert.deepEqual(await names(), beforeBackup);
    assert.equal(await pg.evaluate(() => {
      const bad = structuredClone(ds);
      const flow = bad.workflows[flowKey()];
      flow.steps.push(flow.steps[0]);
      return validState(bad);
    }), false);

    for (const width of [320, 390, 768]) {
      await pg.setViewportSize({width, height: 770});
      await tools.last().click();
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Custom step exceeds viewport ' + width);
      await designer();
      assert.ok(await locator('#dialog').evaluate(el => el.scrollWidth <= el.clientWidth), 'Editor exceeds dialog ' + width);
      await edit('add');
      await rows.last().locator('input').fill('岗位交接');
      await edit('up', rows.last());
      await pg.keyboard.press('Escape');
      assert.deepEqual(await names(), beforeBackup);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
};
