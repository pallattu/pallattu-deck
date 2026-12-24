import { FORMS_API_PAGES } from '../../examples/docs-forms-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneForms } from '../../examples/forms-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'forms',
  productName: 'Pallattu Forms',
  pkgName: '@pallattu/forms',
  baseTitle: 'Pallattu Forms | Zero-Dependency Schema Forms & Multi-Step Wizards',
  docPages: [
    ...FORMS_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'forms-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('forms-')),
  ],
  initDemos: () => {
    initStandaloneForms();
  },
});
