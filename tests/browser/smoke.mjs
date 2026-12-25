// Run after npm run build. Only the disposable profile and loopback fixtures are used.
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { setTimeout, clearTimeout } from 'node:timers';
import { log } from 'node:console';

const brave = process.argv.includes('brave');
const same = process.argv.includes('same');
const cross = same || process.argv.includes('cross');
const name = brave ? 'Brave Browser' : 'Google Chrome';
const binary = process.env.BROWSER_PATH ?? '/Applications/' + name + '.app/Contents/MacOS/' + name;
const temp = mkdtempSync(join(tmpdir(), 'universal-find-'));
let path = resolve('dist');
if (process.argv.includes('archive')) {
  const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const zip = unzipSync(readFileSync('releases/' + name + '-' + version + '.zip'));
  path = join(temp, 'unpacked');
  mkdirSync(join(path, 'assets'), { recursive: true });
  mkdirSync(join(path, 'icons'));
  for (const [file, bytes] of Object.entries(zip)) {
    assert.match(file, /^(?:assets\/|icons\/)?[\w-]+\.(?:js|css|html|json|png)$/);
    assert.ok(readFileSync('dist/' + file).equals(bytes));
    writeFileSync(join(path, file), bytes);
  }
  log('Loaded release files from ZIP');
}
if (cross) {
  path = join(temp, 'fixture');
  cpSync('dist', path, { recursive: true });
  const file = join(path, 'manifest.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(file, JSON.stringify(manifest));
}
const html = readFileSync('tests/browser/reader.html');
const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(request.url === '/other' ? '<title>Other page</title>Some deep work' : html);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const browser = spawn(
  binary,
  [
    '--headless=new',
    ...(process.argv.includes('screenshots') ? ['--window-size=1440,1000'] : []),
    '--remote-debugging-pipe',
    '--enable-unsafe-extension-debugging',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--user-data-dir=' + join(temp, 'profile'),
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
);
const exited = new Promise((resolve) => browser.once('exit', resolve));

// Chromium's local DevTools pipe uses null-terminated JSON messages.
const pending = new Map();
let serial = 0,
  buffer = '';
browser.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  buffer += chunk;
  while (buffer.includes('\0')) {
    const end = buffer.indexOf('\0');
    const event = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    pending.get(event.id)?.(event);
  }
});
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => reject(Error(method + ' timed out')), 12000);
    pending.set(id, (event) => {
      clearTimeout(timer);
      pending.delete(id);
      if (event.error) reject(Error(method + ' ' + event.error.message));
      else resolve(event.result);
    });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
async function until(check, label) {
  for (let i = 0; i < 160; i++) {
    const value = await check();
    if (value) return value;
    await delay(25);
  }
  throw Error('Timeout waiting for ' + label);
}
async function attach(targetId) {
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  async function evaluate(expression) {
    const result = await call('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (result.exceptionDetails)
      throw Error(result.exceptionDetails.exception?.description ?? expression);
    return result.result.value;
  }
  return { call, evaluate };
}
const targets = async (type) =>
  (await send('Target.getTargets', { filter: [{ type }] })).targetInfos;
async function popup(id, url) {
  const tab = await until(async () => (await targets('tab')).find((t) => t.url === url), 'tab');
  await send('Extensions.triggerAction', { id, targetId: tab.targetId });
  const target = await until(
    async () =>
      (await targets('page')).find((t) => t.url === 'chrome-extension://' + id + '/index.html'),
    'toolbar action',
  );
  const ui = await attach(target.targetId);
  await until(
    () =>
      ui.evaluate(
        '!!document.querySelector("#query") && !document.querySelector("#access").hidden',
      ),
    'popup init',
  );
  return ui;
}
async function query(ui, value) {
  await ui.evaluate(
    'query.value=' + JSON.stringify(value) + ';query.dispatchEvent(new Event("input"))',
  );
  await until(() => ui.evaluate('panel.className!=="loading"'), 'search');
}
async function choose(ui, occurrence) {
  const rect = await ui.evaluate(
    'Array.from(document.querySelectorAll(".result")).find(r=>r.textContent.includes("Reading room")).querySelectorAll("mark")[' +
      occurrence +
      '].getBoundingClientRect().toJSON()',
  );
  for (const type of ['mousePressed', 'mouseReleased']) {
    await ui.call('Input.dispatchMouseEvent', {
      type,
      x: rect.x + 5,
      y: rect.y + 4,
      button: 'left',
      clickCount: 1,
    });
  }
}

const selector = '[data-universal-ctrl-f]';
async function toolbar(page) {
  const { root } = await page.call('DOM.getDocument', { depth: 0 });
  const { nodeId } = await page.call('DOM.querySelector', { nodeId: root.nodeId, selector });
  const { node } = await page.call('DOM.describeNode', { nodeId });
  const { object } = await page.call('DOM.resolveNode', {
    backendNodeId: node.shadowRoots[0].backendNodeId,
  });
  return async (body) =>
    (
      await page.call('Runtime.callFunctionOn', {
        objectId: object.objectId,
        functionDeclaration: 'function(){ return ' + body + ' }',
        returnByValue: true,
      })
    ).result.value;
}
async function key(page, key, shift = false) {
  for (const type of ['keyDown', 'keyUp'])
    await page.call('Input.dispatchKeyEvent', { type, key, code: key, modifiers: shift ? 8 : 0 });
}

try {
  const version = await send('Browser.getVersion');
  const { id } = await send('Extensions.loadUnpacked', { path });
  log(
    name,
    version.product,
    same ? 'same-window test copy' : cross ? 'cross-window test copy' : 'production',
  );
  const { targetId } = await send('Target.createTarget', { url: base });
  const page = await attach(targetId);
  const { evaluate, call } = page;
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1060,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await until(() => evaluate('!!document.querySelector("#target")'), 'reader');
  if (cross) await send('Target.createTarget', { url: base + 'other', newWindow: !same });
  await delay(300);
  let ui = await popup(id, cross ? base + 'other' : base);
  const commands = await ui.evaluate('chrome.commands.getAll()');
  log('Commands', commands);
  assert.deepEqual(
    commands.map((command) => command.name),
    ['_execute_action'],
  );
  if (process.platform === 'darwin') assert.equal(commands[0].shortcut, '⌃⇧F');
  await query(ui, 'privatefixture');
  assert.equal(await ui.evaluate('heading.textContent'), 'No matching text');
  await query(ui, 'Deep   Work');
  assert.equal(await ui.evaluate('results.childElementCount'), cross ? 2 : 1);
  if (process.argv.includes('screenshots')) {
    // Let the native popup resize to the rendered results before capturing it.
    await until(
      () =>
        ui.evaluate(
          'innerWidth >= document.body.offsetWidth && innerHeight >= document.body.offsetHeight',
        ),
      'popup resize',
    );
    const clip = await ui.evaluate(
      '({x:0,y:0,width:document.body.offsetWidth,height:document.body.offsetHeight,scale:1})',
    );
    const { data } = await ui.call('Page.captureScreenshot', {
      format: 'png',
      clip,
      captureBeyondViewport: false,
    });
    mkdirSync('test-results', { recursive: true });
    writeFileSync('test-results/verified-popup.png', Buffer.from(data, 'base64'));
  }
  await choose(ui, 1);
  const opened = () =>
    until(() => evaluate('!!document.querySelector("[data-universal-ctrl-f]")'), 'navigation');
  await opened();
  await delay(350);
  let shadow = await toolbar(page);
  const counter = () => shadow('this.querySelector("output").textContent');
  const state =
    await evaluate(`({selected:document.activeElement.hasAttribute('data-universal-ctrl-f'),
    highlights:Array.from(CSS.highlights.values(),h=>h.size),focus:document.hasFocus(),
    top:document.getElementById('target').getBoundingClientRect().top})`);
  log('Navigation', state, await counter());
  assert.equal(await counter(), '2 / 3');
  assert.equal(state.focus, true);
  assert.ok(Math.abs(state.top - 360) < 25);
  assert.deepEqual(state.highlights, [4, 2]);
  assert.ok(state.selected);
  for (const dark of [false, true]) {
    await evaluate('document.documentElement.classList.toggle("dark",' + dark + ')');
    await delay(400);
    if (process.argv.includes('screenshots')) {
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      writeFileSync(
        dark ? 'docs/navigation-dark.png' : 'docs/navigation.png',
        Buffer.from(data, 'base64'),
      );
    }
  }
  await key(page, 'Enter');
  await delay(180);
  assert.equal(await counter(), '3 / 3');
  assert.ok(
    await evaluate(
      'Math.abs(document.querySelector("#nested").getBoundingClientRect().top-innerHeight/2)<30',
    ),
  );
  await key(page, 'Enter');
  assert.equal(await counter(), '1 / 3');
  await key(page, 'Enter', true);
  assert.equal(await counter(), '3 / 3');
  await shadow('this.querySelector("button").click()');
  assert.equal(await counter(), '2 / 3');
  await evaluate('document.querySelector("#nested").remove()');
  await until(async () => (await counter()) === '2 / 2', 'dynamic count');
  // Search the same document again while the previous toolbar is still open.
  ui = await popup(id, base);
  await query(ui, 'deep work');
  await choose(ui, 0);
  await delay(300);
  shadow = await toolbar(page);
  assert.equal(await counter(), '1 / 2');
  assert.equal(await evaluate('document.querySelectorAll("[data-universal-ctrl-f]").length'), 1);
  assert.equal(await evaluate('CSS.highlights.size'), 2);
  await evaluate('document.querySelector("#line").remove()');
  await until(async () => (await counter()) === 'No matches', 'vanished passage');
  await key(page, 'Escape');
  assert.equal(
    await evaluate(
      'CSS.highlights.size+document.querySelectorAll("[data-universal-ctrl-f]").length',
    ),
    0,
  );
  log('Selection, nested scrolling, wrapping, DOM refresh, cleanup passed');
  if (!cross) {
    await call('Page.navigate', { url: base + '?large' });
    await until(
      () => evaluate('document.querySelectorAll("main p").length===10000'),
      'large fixture',
    );
    ui = await popup(id, base + '?large');
    const start = performance.now();
    await query(ui, 'trajectory');
    const scanned = performance.now();
    await choose(ui, 0);
    await opened();
    const installed = performance.now();
    shadow = await toolbar(page);
    assert.equal(await counter(), '1 / 100');
    const units = await evaluate('document.body.textContent.length');
    assert.equal(units, 1070305);
    log(
      '10,000 paragraphs',
      units,
      'UTF-16 units. Input to popup results',
      Math.round(scanned - start),
      'ms. Click to host detected',
      Math.round(installed - scanned),
      'ms.',
    );
    await key(page, 'Escape');
    if (process.argv.includes('measure')) {
      const { build } = await import('vite');
      const bundles = await build({
        configFile: false,
        logLevel: 'silent',
        publicDir: false,
        build: {
          write: false,
          target: 'es2022',
          lib: { entry: 'scripts/measure.ts', name: 'Probe', formats: ['iife'] },
        },
      });
      const chunk = [bundles].flat()[0].output.find((part) => part.type === 'chunk');
      const local = await evaluate('(()=>{' + chunk.code + '\nreturn Probe.measure()})()');
      log(
        'SAMPLE ' +
          JSON.stringify({
            extract: Number(local.extract.toFixed(2)),
            engine: Number(local.engine.toFixed(2)),
            popup: Math.round(scanned - start),
            toolbar: Math.round(installed - scanned),
          }),
      );
    }
  }
  log('PASS');
} finally {
  await send('Browser.close').catch(() => browser.kill());
  await exited;
  server.close();
  rmSync(temp, { recursive: true, force: true });
}
