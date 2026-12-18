import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        dsl: resolve(__dirname, 'src/dsl.ts'),
        markdown: resolve(__dirname, 'src/markdown.ts'),
        core: resolve(__dirname, 'src/entries/core.ts'),
        sequence: resolve(__dirname, 'src/entries/sequence.ts'),
        gitgraph: resolve(__dirname, 'src/entries/gitgraph.ts'),
        timeline: resolve(__dirname, 'src/entries/timeline.ts'),
        journey: resolve(__dirname, 'src/entries/journey.ts'),
        packet: resolve(__dirname, 'src/entries/packet.ts'),
        quadrant: resolve(__dirname, 'src/entries/quadrant.ts'),
        timing: resolve(__dirname, 'src/entries/timing.ts'),
        editor: resolve(__dirname, 'src/entries/editor.ts'),
      },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) =>
        format === 'es' ? `${entryName}.es.js` : `${entryName}.cjs`,
    },
    sourcemap: true,
    emptyOutDir: false,
  },
});
