'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const srcDir = path.join(root, 'src');

const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

const workspace = JSON.parse(read(dataDir, 'workspace.json'));
const roles = JSON.parse(read(dataDir, 'roles.json'));
const business = JSON.parse(read(dataDir, 'business.json'));
const pipeline = JSON.parse(read(dataDir, 'pipeline.json'));
const presets = JSON.parse(read(dataDir, 'presets.json'));
const jobCatalog = JSON.parse(read(dataDir, 'job_catalog.json'));

const sources = [
  ...(workspace.sources || []),
  ...(roles.sources || []),
  ...(business.sources || []),
  ...(pipeline.sources || [])
];

for (const s of sources) {
  if (s.url && !/^https:\/\/[^\s]+$/.test(s.url)) {
    throw new Error('Invalid source URL (must be https:// or empty): ' + s.id + ' -> ' + s.url);
  }
}

if (new Set(sources.map(s => s.id)).size !== sources.length) {
  throw new Error('Duplicate source id detected across data/*.json');
}

const seed = {
  workspace: workspace.workspace,
  asOf: roles.asOf,
  roles: roles.roles,
  business: business.business,
  cases: pipeline.cases,
  actions: pipeline.actions,
  stats: pipeline.stats,
  scope: pipeline.scope,
  initialChecks: pipeline.initialChecks || {},
  sources,
  presets,
  jobCatalog
};

const sourceIds = new Set(sources.map(s => s.id));
for (const row of [...seed.roles, ...seed.business, ...seed.cases, ...seed.actions, ...seed.stats]) {
  for (const id of row.sources || []) {
    if (!sourceIds.has(id)) {
      throw new Error('Unknown source reference "' + id + '" in record "' + row.id + '"');
    }
  }
}

for (const action of seed.actions) {
  action.asOf ??= seed.asOf;
}

const pinned = Array.isArray(seed.workspace?.pinnedActions) ? seed.workspace.pinnedActions : [];
const rank = id => (pinned.includes(id) ? pinned.indexOf(id) : pinned.length);
seed.actions.sort((a, b) => rank(a.id) - rank(b.id));

// Validate industry demo packs as well
for (const [indId, pack] of Object.entries(presets.demoPacks || {})) {
  const packSources = new Set((pack.sources || []).map(s => s.id));
  for (const row of [...(pack.roles || []), ...(pack.business || []), ...(pack.cases || []), ...(pack.actions || []), ...(pack.stats || [])]) {
    for (const id of row.sources || []) {
      if (!packSources.has(id)) {
        throw new Error('Unknown source "' + id + '" in demoPack "' + indId + '" record "' + row.id + '"');
      }
    }
  }
}

const scripts = ['workflow.js', 'base.js', 'ai.js', 'edit.js', 'report.js', 'catalog.js', 'lifecycle.js', 'interview.js', 'integrations.js', 'views.js'].map(name => read(srcDir, name)).join('\n');
new vm.Script(scripts);

const pageTitle = [seed.workspace?.ownerName, seed.workspace?.productName || 'HireKit'].filter(Boolean).join(' · ');

// PDF.js 5.6.205 (Apache-2.0). Keep file:// and portable exports fully offline.
const pdfAsset = name => fs.readFileSync(path.join(srcDir, 'pdfjs', name + '.min.mjs.gz')).toString('base64');
const html = read(srcDir, 'index.template.html')
  .replace('__PAGE_TITLE__', () => pageTitle)
  .replace('/*__CSS__*/', () => read(srcDir, 'workbench.css'))
  .replace('__DATA__', () => JSON.stringify(seed).replace(/</g, '\\u003c'))
  .replace('/*__JS__*/', () => scripts)
  .replace('__PDF_LIB__', () => pdfAsset('pdf'))
  .replace('__PDF_WORKER__', () => pdfAsset('pdf.worker'))
  .replace('</head>', () => '<!-- PDF.js 5.6.205, Mozilla Foundation\n' + read(srcDir, 'pdfjs/LICENSE') + '\n-->\n</head>');

for (const token of ['__PAGE_TITLE__', '/*__CSS__*/', '__DATA__', '/*__JS__*/']) {
  if (html.includes(token)) {
    throw new Error('Unresolved template token: ' + token);
  }
}

const outArg = process.argv[2] || 'docs/index.html';
const outPath = path.resolve(root, outArg);
fs.mkdirSync(path.dirname(outPath), {recursive: true});
fs.writeFileSync(outPath, html, 'utf8');

console.log(JSON.stringify({
  output: path.relative(root, outPath),
  bytes: Buffer.byteLength(html),
  roles: seed.roles.length,
  cases: seed.cases.length,
  business: seed.business.length,
  actions: seed.actions.length,
  sources: seed.sources.length,
  industries: (presets.industries || []).length
}));
