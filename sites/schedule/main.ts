import { SCHEDULE_API_PAGES } from '../../examples/docs-schedule-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import { initStandaloneSchedule } from '../../examples/schedule-demo.js';
import { bootStandaloneProductSite } from '../shared/product-shell.js';

bootStandaloneProductSite({
  product: 'schedule',
  productName: 'Pallattu Schedule',
  pkgName: '@pallattu/schedule',
  baseTitle: 'Pallattu Schedule | Zero-Dependency Gantt Chart & Resource Timeline',
  docPages: [
    ...SCHEDULE_API_PAGES,
    ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'schedule-accessibility'),
    ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('schedule-')),
  ],
  initDemos: () => {
    initStandaloneSchedule();
  },
});
