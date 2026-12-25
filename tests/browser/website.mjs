/* global document, location, innerWidth, scrollTo */
import { strict as assert } from 'node:assert';
import { log } from 'node:console';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright-core';

const root = '/universal-ctrl-f/';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.zip': 'application/zip',
  '.sha256': 'text/plain',
};
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  const file = path === root ? 'index.html' : path.slice(root.length);
  if (
    !path.startsWith(root) ||
    !/^([\w-]+\/)*[\w.-]+$/.test(file) ||
    !existsSync('site-dist/' + file)
  ) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader('content-type', mime[extname(file)] ?? 'text/plain');
  res.end(readFileSync('site-dist/' + file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = process.argv.includes('local')
  ? 'http://127.0.0.1:4173/'
  : 'http://127.0.0.1:' + server.address().port + root;
const name = process.argv.includes('brave') ? 'Brave Browser' : 'Google Chrome';
const capture = process.argv.includes('screenshots');
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ?? '/Applications/' + name + '.app/Contents/MacOS/' + name,
  headless: true,
  chromiumSandbox: true,
  args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
});
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(3500);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(base)) return route.continue();
    errors.push('Unexpected request ' + route.request().url());
    return route.abort();
  });
  async function open(path = '') {
    await page.goto(base + path, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const broken = await page.evaluate(async () => {
      const broken = [];
      for (const image of document.images) {
        image.loading = 'eager';
        try {
          await image.decode();
        } catch {
          broken.push(image.src);
        }
      }
      for (const a of document.links) {
        if (!a.textContent.trim() || !a.getAttribute('href') || a.getAttribute('href') === '#')
          broken.push(a.outerHTML);
        if (a.pathname === location.pathname && a.hash && !document.getElementById(a.hash.slice(1)))
          broken.push(a.hash);
      }
      return broken;
    });
    assert.deepEqual(broken, []);
  }
  async function shot(file, section) {
    if (!capture) return;
    const path = resolve('docs/site-' + file + '.png');
    if (section) await page.locator(section).screenshot({ path });
    else await page.screenshot({ path });
  }
  const query = page.locator('#query');
  const result = page.locator('#results button');
  const tabs = page.locator('#tabs button');
  const count = page.locator('#counter');
  const testWidth = async (width, height) => {
    await page.setViewportSize({ width, height });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow at ' + width,
    );
  };
  await open();
  assert.equal(await tabs.count(), 5);
  assert.ok((await result.count()) >= 2);
  await shot('home');
  await page.locator('.hero .primary').click();
  await shot('demo', '#demo');
  if (capture) await page.screenshot({ path: 'test-results/site-full.png', fullPage: true });
  for (const button of await page.locator('.suggestions button').all()) {
    await button.click();
    assert.equal(await query.inputValue(), await button.textContent());
    assert.ok((await result.count()) >= 2);
  }
  await query.fill('caching a browser');
  assert.equal(await page.locator('#page mark.active').count(), 2);
  await query.fill('bInArY   search');
  assert.equal(await result.count(), 2);
  await result.nth(1).click();
  assert.equal(await page.locator('#domain').textContent(), 'product.example');
  await query.fill('binary search');
  await result.first().locator('mark').nth(1).click();
  assert.equal(await count.innerText(), '2 / 3');
  await page.mouse.move(0, 0);
  await shot('results', '#demo');
  await query.fill('journey back');
  assert.equal(await result.count(), 1);
  assert.equal(await page.locator('#domain').textContent(), 'fieldnotes.example');
  assert.ok((await page.locator('#page').evaluate((node) => node.scrollTop)) > 0);
  assert.equal(
    (await page.locator('#page mark.active').textContent()).toLowerCase(),
    'journey back',
  );
  await query.fill('Kyoto');
  const initial = await count.textContent();
  await page.locator('#prev').click();
  assert.notEqual(initial, await count.textContent());
  await page.locator('#next-hit').click();
  assert.equal(await count.textContent(), initial);
  await query.press('ArrowDown');
  assert.equal(await page.locator('#domain').textContent(), 'product.example');
  await query.press('ArrowUp');
  await query.press('Enter');
  assert.notEqual(await count.textContent(), initial);
  await query.press('Shift+Enter');
  assert.equal(await count.textContent(), initial);
  await query.fill('<input>.+');
  assert.equal(await result.count(), 0);
  assert.equal(await page.locator('#page mark').count(), 0);
  await page.locator('#clear').click();
  assert.equal(await query.inputValue(), '');
  assert.equal(await result.count(), 5);
  for (const tab of await tabs.all()) {
    await tab.click();
    assert.equal(await tab.getAttribute('aria-pressed'), 'true');
  }
  for (const button of await page.locator('.gallery-tabs button').all()) {
    await button.click();
    assert.equal(await page.locator('.shots img:visible').count(), 1);
  }
  for (const summary of await page.locator('summary').all()) {
    await summary.click();
    assert.ok(await summary.evaluate((node) => node.parentElement.open));
    await summary.click();
  }
  for (const a of await page.locator('a[href^="#"]').all()) {
    if ((await a.getAttribute('class')) === 'skip') continue;
    const hash = await a.getAttribute('href');
    await a.click();
    assert.ok(page.url().endsWith(hash));
  }
  // Test a real download under the repository prefix, including the filename and exact bytes.
  const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const zipName = name + '-' + version + '.zip';
  const archive = readFileSync('releases/' + zipName);
  const digest = createHash('sha256').update(archive).digest('hex');
  for (const [selector, expectedName, expected] of [
    ['.download', zipName, archive],
    ['.checksum', zipName + '.sha256', digest + '  ' + zipName + '\n'],
  ]) {
    const link = page.locator('#install ' + selector);
    assert.equal(await link.getAttribute('href'), './downloads/' + expectedName);
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    assert.equal(download.suggestedFilename(), expectedName);
    const file = await download.path();
    if (typeof expected === 'string') assert.equal(readFileSync(file, 'utf8'), expected);
    else assert.deepEqual(readFileSync(file), expected);
  }
  await open('privacy.html');
  assert.equal(await page.locator('h1').innerText(), 'Privacy policy');
  await open('release.html');
  assert.ok((await page.locator('h1').innerText()).includes('0.1.6'));
  await open();
  for (const width of [1280, 1024, 820, 768, 680, 480, 375, 320, 390]) await testWidth(width, 844);
  await page.evaluate(() => scrollTo(0, 0));
  await shot('mobile');
  await page.locator('.mobile-menu').press('Enter');
  assert.equal(await page.locator('nav a:focus').getAttribute('href'), '#demo');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.mobile-menu:focus').count(), 1);
  assert.equal(await page.locator('nav').isVisible(), false);
  await page.locator('.mobile-menu').click();
  await page.locator('nav a[href="#demo"]').click();
  assert.equal(await page.locator('nav').isVisible(), false);
  await query.fill('market');
  assert.equal(await result.count(), 1);
  await result.first().click();
  assert.equal(await page.locator('#domain').textContent(), 'fieldnotes.example');
  await page.locator('#clear').click();
  await tabs.last().click();
  assert.equal(await page.locator('#domain').textContent(), 'product.example');
  assert.deepEqual(errors, []);
  log(
    name,
    'PASS · subpath, asset loading, ZIP, checksum, desktop/mobile demo, navigation, privacy, release and FAQ',
  );
} finally {
  await browser.close();
  server.close();
}
