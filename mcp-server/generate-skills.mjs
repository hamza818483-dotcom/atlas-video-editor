#!/usr/bin/env node
// Regenerate mcp-server/skills.json by scanning custom skills.
// Usage: node generate-skills.mjs [skillsDir]   (default ~/workspace/custom-skills)
// Each <skillsDir>/<id>/SKILL.md contributes {id, name, title, description}:
// name/description from frontmatter (or leading name:/description: lines),
// title from the first "# " heading. No timestamps: output is deterministic.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(
  process.argv[2] || process.env.ATLAS_SKILLS_DIR ||
  path.join(os.homedir(), 'workspace', 'custom-skills'),
);
const out = path.join(here, 'skills.json');

const unquote = (s) => {
  s = s.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    try { return s.startsWith('"') ? JSON.parse(s) : s.slice(1, -1).replace(/''/g, "'"); }
    catch { return s.slice(1, -1); }
  }
  return s;
};

// Value of a `key:` line, joining YAML block scalars (>, |, >-, |-) and
// indented continuation lines that follow it.
function field(lines, key) {
  const i = lines.findIndex((l) => new RegExp(`^${key}:\\s*`).test(l));
  if (i < 0) return '';
  const first = lines[i].replace(new RegExp(`^${key}:\\s*`), '').trim();
  if (/^[>|][+-]?$/.test(first)) {
    const body = [];
    for (let j = i + 1; j < lines.length && (/^\s+\S/.test(lines[j]) || lines[j].trim() === ''); j++) {
      if (lines[j].trim()) body.push(lines[j].trim());
    }
    return body.join(' ');
  }
  return unquote(first);
}

const skills = [];
for (const id of fs.readdirSync(root).sort()) {
  const file = path.join(root, id, 'SKILL.md');
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  // Frontmatter block if present, else the leading lines before the first heading.
  let head = lines.slice(0, 40);
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
    if (end > 0) head = lines.slice(1, end);
  }
  const name = field(head, 'name') || id;
  let description = field(head, 'description');
  const title = (text.match(/^#\s+(.+)$/m)?.[1] || name).trim();
  if (!description) { // first body lines after headings/frontmatter
    description = text.replace(/^---[\s\S]*?^---/m, '')
      .split(/\r?\n/).map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !/^(name|description):/.test(l))
      .slice(0, 2).join(' ').replace(/^[-*]\s*/, '').replace(/\s+/g, ' ');
  }
  skills.push({ id, name, title, description: description.replace(/\s+/g, ' ').slice(0, 400) });
}

fs.writeFileSync(out, JSON.stringify(
  { generatedFrom: '~/workspace/custom-skills/*/SKILL.md', count: skills.length, skills },
  null, 2) + '\n');
console.log(`Wrote ${skills.length} skills to ${out}`);
