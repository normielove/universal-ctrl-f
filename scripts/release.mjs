import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { log } from 'node:console';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import process from 'node:process';
import { unzipSync, zipSync } from 'fflate';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const { name, version } = readJson('package.json');
const manifest = readJson('dist/manifest.json');
assert.deepEqual(manifest, readJson('public/manifest.json'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, 'Universal Ctrl+F');
assert.equal(manifest.version, version);
assert.equal(readJson('package-lock.json').version, version);
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.ok(version.split('.').every((n) => Number(n) < 65536));
assert.ok(manifest.description.length > 0 && manifest.description.length <= 132);
assert.equal(manifest.incognito, 'not_allowed');
assert.deepEqual(manifest.permissions, ['activeTab', 'scripting']);
assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
assert.equal(manifest.host_permissions, undefined);
assert.equal(manifest.content_scripts, undefined);
assert.equal(manifest.action.default_popup, 'index.html');
assert.deepEqual(manifest.background, { service_worker: 'background.js', type: 'module' });
assert.deepEqual(manifest.commands, {
  _execute_action: { suggested_key: { default: 'Alt+Shift+F', mac: 'MacCtrl+Shift+F' } },
});
assert.ok(manifest.content_security_policy.extension_pages.includes("connect-src 'none'"));

const expected = new Set(['index.html', 'popup.js', 'background.js', 'manifest.json']);
for (const size of [16, 32, 48, 128]) {
  const file = 'icons/' + size + '.png';
  assert.equal(manifest.icons[size], file);
  if (size <= 48) assert.equal(manifest.action.default_icon[size], file);
  const png = readFileSync('dist/' + file);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), size);
  assert.equal(png.readUInt32BE(20), size);
  expected.add(file);
}
const html = readFileSync('dist/index.html', 'utf8');
assert.match(html, /src="\.\/popup\.js"/);
const entries = ['index.html', 'background.js', 'popup.js']
  .map((file) => readFileSync('dist/' + file, 'utf8'))
  .join('\n');
for (const match of entries.matchAll(/assets\/[\w-]+\.(?:js|css)/g)) expected.add(match[0]);
for (const pattern of [/^assets\/page-[\w-]+\.js$/, /^assets\/popup-[\w-]+\.css$/]) {
  assert.ok(
    [...expected].some((file) => pattern.test(file)),
    'Missing referenced asset ' + pattern,
  );
}
const files = {};
for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  assert.ok(!entry.isSymbolicLink(), 'No symlinks in the build');
  if (entry.isDirectory() || entry.name === '.DS_Store') continue;
  const path = join(entry.parentPath, entry.name);
  const file = relative('dist', path).split(sep).join('/');
  assert.ok(expected.has(file), 'Unexpected build file ' + file);
  const data = readFileSync(path);
  assert.ok(data.length > 0);
  if (!file.endsWith('.png'))
    assert.doesNotMatch(
      data.toString(),
      /sourceMappingURL|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[\w]{32,}|AKIA[A-Z0-9]{16}|_authToken|\/Users\//,
    );
  files[file] = data;
}
const names = [...expected].sort();
assert.deepEqual(Object.keys(files).sort(), names);
log(
  'Verified Manifest V3, permission scope, version, icon sizes and ' +
    names.length +
    ' production files.',
);

if (process.argv.includes('--zip')) {
  mkdirSync('releases', { recursive: true });
  const path = 'releases/' + name + '-' + version + '.zip';
  const sorted = Object.fromEntries(names.map((file) => [file, files[file]]));
  writeFileSync(path, zipSync(sorted, { level: 9, mtime: new Date(2000, 0, 1) }));
  const archive = readFileSync(path);
  const expanded = unzipSync(archive);
  assert.deepEqual(Object.keys(expanded).sort(), names);
  for (const file of names)
    assert.ok(Buffer.from(expanded[file]).equals(files[file]), 'Mismatch ' + file);
  log(
    path,
    archive.byteLength + ' bytes',
    'SHA-256',
    createHash('sha256').update(archive).digest('hex'),
  );
}
