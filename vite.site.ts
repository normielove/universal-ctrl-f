import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import metadata from './package.json' with { type: 'json' };
const { version } = metadata;
const filename = metadata.name + '-' + version + '.zip';
const download = './downloads/' + filename;

const slug = process.env.SITE_REPOSITORY || '';
if (slug && !/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(slug))
  throw new Error('Expected SITE_REPOSITORY=owner/repository');
const repo = slug ? 'https://github.com/' + slug : '';

// Both public documents intentionally use only headings and prose. Escape text
// before inserting it so the public pages stay in sync with the review copies.
function article(path: string) {
  return readFileSync(path, 'utf8')
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const tag = block.startsWith('# ') ? 'h1' : block.startsWith('## ') ? 'h2' : 'p';
      const content = block
        .replace(/^#{1,2} /, '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
      return '<' + tag + '>' + content + '</' + tag + '>';
    })
    .join('\n');
}

export default defineConfig({
  root: 'website',
  publicDir: false,
  base: './',
  build: {
    outDir: '../site-dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: ['index', 'privacy', 'release'].map((page) => resolve('website', page + '.html')),
    },
  },
  plugins: [
    {
      name: 'project-pages',
      configureServer(server) {
        // Relative URLs outside the site root are bundled by Vite in production.
        // Serve only these shared images when the browser resolves them in dev.
        const images = new Set([
          '/public/icons/128.png',
          '/docs/popup.png',
          '/docs/navigation.png',
          '/docs/navigation-dark.png',
        ]);
        server.middlewares.use((req, res, next) => {
          const path = req.url?.split('?')[0];
          if (!path || !images.has(path)) return next();
          res.setHeader('Content-Type', 'image/png');
          res.end(readFileSync(path.slice(1)));
        });
      },
      generateBundle() {
        // site:build first packages and validates the extension from this same checkout.
        const zip = readFileSync('releases/' + filename);
        const digest = createHash('sha256').update(zip).digest('hex');
        this.emitFile({ type: 'asset', fileName: 'downloads/' + filename, source: zip });
        this.emitFile({
          type: 'asset',
          fileName: 'downloads/' + filename + '.sha256',
          source: digest + '  ' + filename + '\n',
        });
        this.emitFile({
          type: 'asset',
          fileName: 'inter-license.txt',
          source: readFileSync('node_modules/@fontsource-variable/inter/LICENSE', 'utf8'),
        });
      },
      transformIndexHtml: {
        order: 'pre',
        handler(html, context) {
          const repository = repo ? '<a href="' + repo + '">GitHub ↗</a>' : '';
          const obtain = context.server
            ? '<p>Run <code>npm run package</code> to create the ZIP in <code>releases/</code>.</p>'
            : '<a class="button primary download" href="' +
              download +
              '" download>' +
              '<svg aria-hidden="true"><use href="#download" /></svg>Download ZIP</a>' +
              '<a class="checksum" href="' +
              download +
              '.sha256" download>SHA-256 checksum</a>';
          return html
            .replaceAll('<!--repository-->', repository)
            .replace('<!--obtain-->', () => obtain)
            .replaceAll('<!--version-->', version)
            .replace('<!--policy-->', () => article('PRIVACY.md'))
            .replace('<!--notes-->', () => article('RELEASE_NOTES.md'));
        },
      },
    },
  ],
});
