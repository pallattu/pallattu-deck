import { initStandaloneLayout } from '../../examples/layout-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'layout',
  productName: 'Pallattu Layout',
  pkgName: '@pallattu/layout',
  baseTitle: 'Pallattu Layout | Zero-Dependency Grid Math & Drag/Resize Engine',
  docPages: [],
  initDemos: () => {
    initStandaloneLayout();
  },
});
