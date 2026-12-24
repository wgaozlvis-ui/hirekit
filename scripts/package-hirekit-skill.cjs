'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sourceRoot = path.join(root, 'skills');
const output = path.resolve(process.argv[2] || path.join(root, 'dist', 'hirekit-hrbp'));
const manifestPath = path.join(sourceRoot, 'hirekit-hrbp', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

fs.rmSync(output, {recursive: true, force: true});
fs.mkdirSync(path.join(output, 'modules'), {recursive: true});
fs.cpSync(path.join(sourceRoot, 'hirekit-hrbp', 'SKILL.md'), path.join(output, 'SKILL.md'));
fs.cpSync(manifestPath, path.join(output, 'manifest.json'));
fs.cpSync(path.join(sourceRoot, 'hirekit-hrbp', 'policies'), path.join(output, 'policies'), {recursive: true});

for (const module of manifest.modules) {
  const source = path.join(sourceRoot, module.id);
  if (!fs.existsSync(path.join(source, 'SKILL.md'))) throw new Error('Missing module SKILL.md: ' + module.id);
  fs.cpSync(source, path.join(output, 'modules', module.id), {recursive: true});
}

fs.writeFileSync(path.join(output, 'README.md'), `# HireKit HRBP 总控 Skill\n\n把整个目录复制到同事使用的 Agent 的 skills 目录，加载根目录的 \`SKILL.md\`。总控会按任务读取 modules 下的专业 Skill。\n\n支持新手模式、专家模式和管理者模式。没有 AI 配置时，仍可使用本地规则和脱敏 Prompt。\n`, 'utf8');
console.log(JSON.stringify({status: 'ok', output, modules: manifest.modules.length, policies: manifest.policies.length}));
