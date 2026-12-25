import { extractPageText } from '../src/content/extract';
import { searchPages } from '../src/search/linear';

// Bundled only for the synthetic browser fixture. Never imported by the extension.
export function measure() {
  const text = extractPageText();
  const pages = [{ id: 1, title: 'Benchmark', domain: 'fixture.test', text }];
  const query = 'trajectory';
  if (searchPages(pages, query).length !== 1) throw new Error('Unexpected benchmark input');
  const start = performance.now();
  const sample = extractPageText();
  const extracted = performance.now();
  const hits = searchPages(pages, query);
  const end = performance.now();
  if (sample !== text || hits.length !== 1) throw new Error('Unstable fixture');
  return { extract: extracted - start, engine: end - extracted };
}
