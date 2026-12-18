import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        tokens: resolve(__dirname, 'src/tokens.ts'),
        primitives: resolve(__dirname, 'src/primitives.ts'),
        tabs: resolve(__dirname, 'src/tabs.ts'),
        accordion: resolve(__dirname, 'src/accordion.ts'),
        stepper: resolve(__dirname, 'src/stepper.ts'),
        dialog: resolve(__dirname, 'src/dialog.ts'),
        menu: resolve(__dirname, 'src/menu.ts'),
        toast: resolve(__dirname, 'src/toast.ts'),
        kanban: resolve(__dirname, 'src/kanban.ts'),
        calendar: resolve(__dirname, 'src/calendar.ts'),
        timeline: resolve(__dirname, 'src/timeline.ts'),
        command: resolve(__dirname, 'src/command.ts'),
        'split-pane': resolve(__dirname, 'src/split-pane.ts'),
        'date-picker': resolve(__dirname, 'src/date-picker.ts'),
        combobox: resolve(__dirname, 'src/combobox.ts'),
        tree: resolve(__dirname, 'src/tree.ts'),
        popover: resolve(__dirname, 'src/popover.ts'),
        segmented: resolve(__dirname, 'src/segmented.ts'),
        navigation: resolve(__dirname, 'src/navigation.ts'),
        slider: resolve(__dirname, 'src/slider.ts'),
        'file-upload': resolve(__dirname, 'src/file-upload.ts'),
        'app-shell': resolve(__dirname, 'src/app-shell.ts'),
        carousel: resolve(__dirname, 'src/carousel.ts'),
        toolbar: resolve(__dirname, 'src/toolbar.ts'),
        'context-menu': resolve(__dirname, 'src/context-menu.ts'),
        rating: resolve(__dirname, 'src/rating.ts'),
        otp: resolve(__dirname, 'src/otp.ts'),
        'color-picker': resolve(__dirname, 'src/color-picker.ts'),
        transfer: resolve(__dirname, 'src/transfer.ts'),
      },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) =>
        format === 'es' ? `${entryName}.es.js` : `${entryName}.cjs`,
    },
    sourcemap: true,
    emptyOutDir: false,
  },
});
