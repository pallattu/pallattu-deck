import { QUERY_API_PAGES } from '../../examples/docs-query-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneQuery } from '../../examples/query-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'query',
  productName: 'Pallattu Query',
  pkgName: '@pallattu/query',
  baseTitle: 'Pallattu Query | Zero-Dependency Visual Rule & Filter Builder',
  docPages: [
    ...QUERY_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'query-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('query-')),
  ],
  initDemos: () => {
    initStandaloneQuery();
  },
});
