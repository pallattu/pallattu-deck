import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { extractProductSections, renderStandaloneProductShell } from './extract-product-html.js';

const MARKER_RE = /<!--\s*PALLATTU_PRODUCT_SHELL:([a-z0-9-]+)\|([^|]+)\|([^\s]+)\s*-->/g;

export function pallattuProductSitesPlugin(rootDir = process.cwd()): Plugin {
  const indexHtmlPath = resolve(rootDir, 'index.html');

  return {
    name: 'pallattu-product-sites',
    transformIndexHtml(html) {
      if (!MARKER_RE.test(html)) return html;
      MARKER_RE.lastIndex = 0;

      const indexHtml = readFileSync(indexHtmlPath, 'utf8');
      return html.replace(MARKER_RE, (_full, product: string, productName: string, pkgName: string) => {
        const sections = extractProductSections(indexHtml, product.trim());
        return renderStandaloneProductShell({
          product: product.trim(),
          productName: productName.trim(),
          pkgName: pkgName.trim(),
          ...sections,
        });
      });
    },
  };
}
