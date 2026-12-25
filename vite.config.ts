import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: { popup: 'index.html', background: 'src/browser/background.ts' },
      output: { entryFileNames: '[name].js' },
    },
    target: 'es2022',
    modulePreload: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
