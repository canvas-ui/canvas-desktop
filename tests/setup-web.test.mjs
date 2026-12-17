import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('desktop setup diagnoses a missing sibling and preserves existing web sources', t => {
  const root = mkdtempSync(join(tmpdir(), 'canvas-web-setup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const web = join(root, 'canvas-web');
  const scripts = join(root, 'canvas-desktop', 'scripts');
  const script = join(scripts, 'setup-web.mjs');
  mkdirSync(scripts, { recursive: true });
  copyFileSync(new URL('../scripts/setup-web.mjs', import.meta.url), script);
  const run = mode => spawnSync(process.execPath, [script, mode], { cwd: root, encoding: 'utf8' });

  const missing = run('--check');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /node scripts\/setup-web\.mjs/);
  mkdirSync(web);
  assert.equal(run('--checkout-only').status, 1);
  mkdirSync(join(web, 'src'));
  const manifest = '{"name":"@augmentd-labs/canvas-web"}';
  writeFileSync(join(web, 'package.json'), manifest);
  assert.equal(run('--checkout-only').status, 0);
  assert.equal(readFileSync(join(web, 'package.json'), 'utf8'), manifest);
  assert.match(run('--check').stderr, /dependencies are missing/);
  mkdirSync(join(web, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts'), { recursive: true });
  assert.equal(run('--check').status, 0);
});
