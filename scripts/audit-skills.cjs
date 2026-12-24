'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const skillsDir = path.join(root, 'skills');
const routerPath = path.join(skillsDir, 'recruiting-router', 'SKILL.md');
const masterPath = path.join(skillsDir, 'hirekit-hrbp', 'SKILL.md');
const manifestPath = path.join(skillsDir, 'hirekit-hrbp', 'manifest.json');
const readmePath = path.join(root, 'README.md');

const routerText = fs.readFileSync(routerPath, 'utf8');
const masterText = fs.readFileSync(masterPath, 'utf8');
const readmeText = fs.readFileSync(readmePath, 'utf8');
const dirs = fs.readdirSync(skillsDir, {withFileTypes: true}).filter(d => d.isDirectory()).map(d => d.name);

const errors = [];
const warnings = [];

if (!fs.existsSync(masterPath) || !fs.existsSync(manifestPath)) {
  errors.push('hirekit-hrbp: Missing master SKILL.md or manifest.json');
} else {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.name !== 'hirekit-hrbp' || !Array.isArray(manifest.modules) || manifest.modules.length < 10) {
      errors.push('hirekit-hrbp: Invalid manifest or too few modules');
    }
    for (const module of manifest.modules || []) {
      if (!fs.existsSync(path.join(skillsDir, module.id, 'SKILL.md'))) errors.push(`hirekit-hrbp: Missing module ${module.id}`);
      if (!masterText.includes(module.id)) errors.push(`hirekit-hrbp: Module ${module.id} not referenced by master Skill`);
    }
    for (const policy of manifest.policies || []) {
      if (!fs.existsSync(path.join(skillsDir, 'hirekit-hrbp', policy))) errors.push(`hirekit-hrbp: Missing policy ${policy}`);
    }
  } catch (err) {
    errors.push('hirekit-hrbp: Invalid manifest JSON');
  }
}

for (const dir of dirs) {
  const file = path.join(skillsDir, dir, 'SKILL.md');
  if (!fs.existsSync(file)) {
    errors.push(`Missing SKILL.md in skills/${dir}`);
    continue;
  }
  const text = fs.readFileSync(file, 'utf8');
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!fm) {
    errors.push(`${dir}: Missing YAML frontmatter`);
    continue;
  }
  const nameMatch = /^name:\s*(.+)$/m.exec(fm[1]);
  const descMatch = /^description:\s*(.+)$/m.exec(fm[1]);
  const name = nameMatch ? nameMatch[1].trim() : '';
  const desc = descMatch ? descMatch[1].trim() : '';

  if (name !== dir) errors.push(`${dir}: Frontmatter name "${name}" does not match folder name`);
  if (desc.length < 40) errors.push(`${dir}: Description too short (${desc.length} chars)`);
  if (!/##\s*[一二三四五六七八九十0-9、.\s]*(工作流|核心|第一步|输出|红线)/.test(text)) {
    errors.push(`${dir}: Missing structured workflow/core sections`);
  }
  if (!/(边界|红线|铁律|原则|规范|禁止|不得|严禁)/.test(text)) {
    warnings.push(`${dir}: No explicit boundary/anti-hallucination guardrail found`);
  }
  if (dir !== 'recruiting-router' && !routerText.includes(dir)) {
    errors.push(`${dir}: Not registered in recruiting-router/SKILL.md`);
  }
  if (!readmeText.includes(dir)) {
    errors.push(`${dir}: Not documented in README.md`);
  }
}

if (errors.length) {
  console.error('Skill audit FAILED:', errors);
  process.exit(1);
}

console.log(JSON.stringify({
  status: 'ok',
  totalSkills: dirs.length,
  warnings
}));
