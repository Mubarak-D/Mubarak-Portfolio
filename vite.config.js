import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const root = import.meta.dirname;
// <!--@name--> inlines partials/name.html; <!--@icon:name--> inlines a Phosphor icon.
const inline = (html) =>
  html.replace(/<!--@([\w:-]+)-->/g, (_, key) =>
    key.startsWith('icon:')
      ? readFileSync(resolve(root, `node_modules/@phosphor-icons/core/assets/regular/${key.slice(5)}.svg`), 'utf8').replace('<svg', '<svg aria-hidden="true"')
      : inline(readFileSync(resolve(root, `partials/${key}.html`), 'utf8'))
  );
const partials = { name: 'partials', transformIndexHtml: inline };

export default defineConfig({
  base: './', // served from mubarak-d.github.io/Mubarak-Portfolio/
  plugins: [partials],
  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        work: resolve(import.meta.dirname, 'work.html'),
        about: resolve(import.meta.dirname, 'about.html'),
      },
    },
  },
});
