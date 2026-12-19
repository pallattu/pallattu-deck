import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const file = path => fileURLToPath(new URL(path, import.meta.url));
const [bundle] = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: file('src/widget.ts'), name: 'PallattuFlowWidget', formats: ['iife'] },
    target: 'es2022',
    minify: 'esbuild',
  },
});
const html = await readFile(file('src/widget.html'), 'utf8');
const script = bundle.output[0].code.replace(/<\/script/gi, '<\\/script');
const page = html.replace('<!-- bundle -->', () => '<script>' + script + '</script>');
if (process.argv.includes('--stdout')) {
  process.stdout.write(page);
} else {
  await mkdir(file('dist/'), { recursive: true });
  await writeFile(file('dist/flow.html'), page);
}
