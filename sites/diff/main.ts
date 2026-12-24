import { DIFF_API_PAGES } from '../../examples/docs-diff-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneDiff } from '../../examples/diff-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'diff',
  productName: 'Pallattu Diff',
  pkgName: '@pallattu/diff',
  baseTitle: 'Pallattu Diff | Zero-Dependency Record & Config Diff Viewer',
  docPages: [
    ...DIFF_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'diff-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('diff-')),
  ],
  initDemos: () => {
    initStandaloneDiff();
  },
});
