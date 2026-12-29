'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const names = ['index.html', 'index (1).html', 'kasirkita-app-original.html'];
const redact = text => String(text).replace(/sb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, '[REDACTED_KEY]').replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_TOKEN]');
const report = { kind: 'static-code-inspection-only', generatedAt: new Date().toISOString(), commit: process.env.GITHUB_SHA || null, dataAccess: 'none', files: [] };
for (const name of names) {
  if (!fs.existsSync(name)) { report.files.push({ name, missing: true }); continue; }
  const source = fs.readFileSync(name, 'utf8');
  const entry = { name, bytes: Buffer.byteLength(source), gitBlobSha: crypto.createHash('sha1').update('blob ' + Buffer.byteLength(source) + '\0').update(source).digest('hex'), scripts: [] };
  let index = 0;
  for (const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attributes = match[1];
    const src = attributes.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1] || null;
    const type = attributes.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1] || 'text/javascript';
    const line = source.slice(0, match.index).split('\n').length;
    const script = { index: index++, line, src, type, characters: match[2].length };
    if (!src && ['text/javascript', 'application/javascript'].includes(type)) {
      try { new vm.Script(match[2], { filename: name + ':script-' + script.index }); script.syntax = 'pass'; }
      catch (error) { script.syntax = 'fail'; script.error = redact(error.stack).slice(0, 1800); }
    } else { script.syntax = 'not-checked'; }
    entry.scripts.push(script);
  }
  const limit = name === 'index (1).html' ? 8000 : name === 'kasirkita-app-original.html' ? 3200 : 1000;
  entry.tailExcerpt = redact(source.slice(-limit));
  report.files.push(entry);
}
fs.mkdirSync('.diagnostics', { recursive: true });
const output = JSON.stringify(report, null, 2);
fs.writeFileSync('.diagnostics/kasirkita-loading.json', output + '\n');
console.log(JSON.stringify(report.files.map(({ name, bytes, scripts }) => ({ name, bytes, scripts })), null, 2));
console.log('Static inspection complete. No application scripts executed and no business data read or changed.');
