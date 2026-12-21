import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'festival-syntax-'));

function checkSyntax(file) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${file}: ${result.stderr}`);
}

function resolveLocalAsset(dir, rawPath) {
  const clean = rawPath.split(/[?#]/)[0];
  return clean.startsWith('/') ? path.join(root, clean.slice(1)) : path.resolve(dir, clean);
}

function checkJsonFile(relPath, { optional = false } = {}) {
  const full = path.join(root, relPath);
  if (!fs.existsSync(full)) {
    if (optional) return null;
    assert.fail(`Missing required JSON/config file: ${relPath}`);
  }
  const buf = fs.readFileSync(full);
  assert.ok(!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf), `${relPath} must be UTF-8 without BOM`);
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch (err) {
    assert.fail(`Invalid JSON in ${relPath}: ${err.message}`);
  }
}

try {
  // 1. Validate root JS files (including Worker entry stream-worker.js)
  for (const name of fs.readdirSync(root)) {
    if (name.endsWith('.js')) checkSyntax(path.join(root, name));
  }

  // 2. Validate js/ modules and relative ES imports
  for (const name of fs.readdirSync(path.join(root, 'js'))) {
    if (!name.endsWith('.js')) continue;
    const file = path.join(root, 'js', name);
    checkSyntax(file);
    for (const [, target] of fs.readFileSync(file, 'utf8').matchAll(/(?:from\s+|import\s*)["'](\.[^"']+)["']/g)) {
      assert.ok(fs.existsSync(path.resolve(path.dirname(file), target)), `${file}: missing import ${target}`);
    }
  }

  // 3. Validate JSON & static hosting configuration files
  checkJsonFile('package.json');
  checkJsonFile('firebase.json');
  checkJsonFile('data/editions.json');
  const manifest = checkJsonFile('manifest.webmanifest', { optional: true });
  if (manifest && Array.isArray(manifest.icons)) {
    for (const icon of manifest.icons) {
      if (icon?.src && !/^https?:/.test(icon.src)) {
        assert.ok(fs.existsSync(path.resolve(root, icon.src)), `manifest.webmanifest: missing icon ${icon.src}`);
      }
    }
  }
  const wrangler = checkJsonFile('wrangler.jsonc', { optional: true });
  if (wrangler) {
    if (wrangler.main) {
      assert.ok(fs.existsSync(path.resolve(root, wrangler.main)), `wrangler.jsonc: missing main entry ${wrangler.main}`);
    }
    if (wrangler.assets?.directory) {
      assert.ok(fs.existsSync(path.resolve(root, wrangler.assets.directory)), `wrangler.jsonc: missing assets.directory ${wrangler.assets.directory}`);
    }
  }

  // 4. Validate HTML local script/stylesheet/manifest references & inline JS syntax
  for (const dir of [root, path.join(root, 'en'), path.join(root, 'lt')]) {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.html')) continue;
      const file = path.join(dir, name);
      const text = fs.readFileSync(file, 'utf8');

      for (const match of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
        const [, attributes, code] = match;
        const src = attributes.match(/src=["']([^"']+)/)?.[1];
        if (src && !/^(?:https?:|\/\/|data:)/.test(src)) {
          assert.ok(fs.existsSync(resolveLocalAsset(dir, src)), `${path.relative(root, file)}: missing script ${src}`);
        }
        if (!src && !attributes.includes('application/ld+json') && code.trim()) {
          const isModule = /\btype=["']module["']/i.test(attributes);
          const inline = path.join(scratch, isModule ? 'inline.mjs' : 'inline.js');
          fs.writeFileSync(inline, code, 'utf8');
          checkSyntax(inline);
        }
      }

      for (const match of text.matchAll(/<link\b([^>]*)>/gi)) {
        const attrs = match[1];
        const rel = attrs.match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase() || '';
        if (rel !== 'stylesheet' && rel !== 'manifest') continue;
        const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1];
        if (href && !/^(?:https?:|\/\/|data:)/.test(href)) {
          assert.ok(fs.existsSync(resolveLocalAsset(dir, href)), `${path.relative(root, file)}: missing ${rel} ${href}`);
        }
      }
    }
  }

  console.log('Static scripts, module imports and inline JavaScript passed.');
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
