import { INGEST_API_PAGES } from '../../examples/docs-ingest-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneIngest } from '../../examples/ingest-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'ingest',
  productName: 'Pallattu Ingest',
  pkgName: '@pallattu/ingest',
  baseTitle: 'Pallattu Ingest | Zero-Dependency CSV, TSV & XLSX Ingestion Wizard',
  docPages: [
    ...INGEST_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'ingest-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('ingest-')),
  ],
  initDemos: () => {
    initStandaloneIngest();
  },
});
