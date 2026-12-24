import { UI_API_PAGES } from '../../examples/docs-ui-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneUi } from '../../examples/ui-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'ui',
  productName: 'Pallattu UI',
  pkgName: '@pallattu/ui',
  baseTitle: 'Pallattu UI | Zero-Dependency Accessible Components & Design Tokens',
  defaultExampleView: 'overview',
  docPages: [
    ...UI_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'ui-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('ui-')),
  ],
  initDemos: () => {
    initStandaloneUi();
    void import('../../examples/reference-ops-app.js').then((m) => m.initReferenceOpsApp());
  },
});
