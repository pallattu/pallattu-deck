import { TRANSPORT_API_PAGES } from '../../examples/docs-transport-api.js';
import { initStandaloneTransport } from '../../examples/transport-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'transport',
  productName: 'Pallattu Transport',
  pkgName: '@pallattu/transport',
  baseTitle: 'Pallattu Transport | Zero-Dependency Fetch Middleware & Streaming',
  docPages: [...TRANSPORT_API_PAGES],
  initDemos: () => {
    initStandaloneTransport();
  },
});
