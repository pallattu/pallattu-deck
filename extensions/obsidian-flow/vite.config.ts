import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@pallattu/flow/markdown': resolve(__dirname, '../../packages/flow/src/markdown.ts'),
      '@pallattu/flow/dsl': resolve(__dirname, '../../packages/flow/src/dsl.ts'),
      '@pallattu/flow': resolve(__dirname, '../../packages/flow/src/index.ts'),
    },
  },
  build: {
    outDir: resolve(__dirname, 'dist'),
    lib: {
      entry: resolve(__dirname, 'src/main.ts'),
      formats: ['cjs'],
      fileName: () => 'main.js',
    },
    rollupOptions: {
      external: ['obsidian'],
      output: {
        exports: 'default',
      },
    },
    sourcemap: true,
    emptyOutDir: true,
  },
});
