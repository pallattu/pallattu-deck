import { CHARTS_API_PAGES } from '../../examples/docs-charts-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneCharts } from '../../examples/charts-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'charts',
  productName: 'Pallattu Charts',
  pkgName: '@pallattu/charts',
  baseTitle: 'Pallattu Charts | 33 Zero-Dependency Native SVG Charts & KPI Cards',
  docPages: [
    ...CHARTS_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'charts-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('charts-')),
  ],
  initDemos: ({ showToast, onThemeChange }) => {
    const mountedCharts = initStandaloneCharts({ showToast });
    onThemeChange(() => {
      for (const chart of mountedCharts) chart.resize();
    });
  },
});
