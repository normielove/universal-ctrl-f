import { execFileSync } from 'node:child_process';
import { log } from 'node:console';
import process from 'node:process';
import assert from 'node:assert/strict';

const browsers = process.argv.slice(2);
if (!browsers.length) browsers.push('chrome', 'brave');
for (const browser of browsers) {
  assert.ok(['chrome', 'brave'].includes(browser), 'Use chrome or brave');
  const samples = [];
  for (let run = 1; run <= 3; run++) {
    const output = execFileSync(process.execPath, ['tests/browser/smoke.mjs', browser, 'measure'], {
      encoding: 'utf8',
      timeout: 90000,
    });
    const line = output.split('\n').find((row) => row.startsWith('SAMPLE '));
    assert.ok(line && output.includes('PASS'), 'Incomplete browser run');
    const sample = JSON.parse(line.slice(7));
    samples.push(sample);
    log(browser, 'run', run, sample);
  }
  const medians = Object.fromEntries(
    Object.keys(samples[0]).map((metric) => [
      metric,
      samples.map((row) => row[metric]).sort((a, b) => a - b)[1],
    ]),
  );
  log(browser, 'median milliseconds', medians);
}
