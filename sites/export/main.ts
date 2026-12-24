import { EXPORT_API_PAGES } from '../../examples/docs-export-api.js';
import { EXPORT_JAVA_API_PAGES } from '../../examples/docs-export-java-api.js';
import { initStandaloneExport } from '../../examples/export-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'export',
  productName: 'Pallattu Export',
  pkgName: '@pallattu/export',
  baseTitle: 'Pallattu Export | Zero-Dependency Native PPTX & PDF Exporters',
  docPages: [
    ...EXPORT_API_PAGES,
    ...EXPORT_JAVA_API_PAGES,
  ],
  initDemos: () => {
    initStandaloneExport();
  },
});
