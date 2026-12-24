import { TABLE_API_PAGES } from '../../examples/docs-table-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneTable } from '../../examples/table-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';
import type { Chart } from '@pallattu/charts';

const mountedCharts: Chart[] = [];

bootStandaloneProductSite({
  product: 'table',
  productName: 'Pallattu Table',
  pkgName: '@pallattu/table',
  baseTitle: 'Pallattu Table | Zero-Dependency Virtualized Data Grid & Pivot Table',
  docPages: [
    ...TABLE_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'table-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('table-')),
  ],
  initDemos: ({ showToast, onThemeChange }) => {
    initStandaloneTable({ showToast, mountedCharts });
    onThemeChange(() => {
      for (const chart of mountedCharts) chart.resize();
    });
  },
});
