import {
  PallattuQuery,
  QUERY_SCHEMA_VERSION,
  toTableColumnFilters,
  type QueryAst,
  type QueryFieldSchema,
} from '@pallattu/query';

const SCHEMA: QueryFieldSchema[] = [
  {
    name: 'status',
    label: 'Status',
    type: 'enum',
    column: 'orders.status',
    options: [
      { value: 'open', label: 'Open' },
      { value: 'pending', label: 'Pending' },
      { value: 'closed', label: 'Closed' },
    ],
  },
  { name: 'amount', label: 'Amount ($)', type: 'number', column: 'orders.amount' },
  { name: 'createdAt', label: 'Created Date', type: 'date', column: 'orders.created_at' },
  { name: 'region', label: 'Region', type: 'string', column: 'orders.region' },
];

const SAMPLE_RECORDS = [
  { id: 'ORD-101', status: 'open', amount: 1850, createdAt: '2026-03-14T10:00:00Z', region: 'North America' },
  { id: 'ORD-102', status: 'closed', amount: 420, createdAt: '2026-03-09T09:00:00Z', region: 'Europe West' },
  { id: 'ORD-103', status: 'pending', amount: 3100, createdAt: '2026-03-12T15:00:00Z', region: 'North America' },
  { id: 'ORD-104', status: 'open', amount: 950, createdAt: '2026-02-20T12:00:00Z', region: 'Asia Pacific' },
];

const INITIAL_AST: QueryAst = {
  schemaVersion: QUERY_SCHEMA_VERSION,
  root: {
    id: 'root',
    kind: 'group',
    combinator: 'and',
    children: [
      { id: 'r1', kind: 'rule', field: 'status', operator: 'in', value: ['open', 'pending'] },
      { id: 'r2', kind: 'rule', field: 'amount', operator: 'gte', value: 1000 },
    ],
  },
};

const host = document.getElementById('query-mount');
const outputEl = document.getElementById('query-output');
const themeBtn = document.getElementById('toggle-theme');

if (host) {
  let theme: 'light' | 'dark' = 'light';

  const updatePreview = (query: PallattuQuery): void => {
    if (!outputEl) return;
    let sqlLine = '';
    try {
      const sql = query.toSql({ dialect: 'postgres' });
      sqlLine = `SQL: ${sql.sql}\nParams: ${JSON.stringify(sql.params)}`;
    } catch (err) {
      sqlLine = `SQL Note: ${err instanceof Error ? err.message : String(err)}`;
    }
    const matched = query.evaluate(SAMPLE_RECORDS);
    const tableFilters = toTableColumnFilters(query.getAst(), SCHEMA);
    outputEl.textContent = [
      sqlLine,
      `Matched (${matched.length}/${SAMPLE_RECORDS.length}): ${matched.map((r) => String(r.id)).join(', ') || 'none'}`,
      `Table adapter keys: ${Object.keys(tableFilters.columnFilters).join(', ') || 'none'}`,
    ].join('\n');
  };

  const query = new PallattuQuery(host, {
    schema: SCHEMA,
    ast: INITIAL_AST,
    theme,
    onChange: () => updatePreview(query),
  });

  updatePreview(query);

  themeBtn?.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.textContent = theme === 'light' ? 'Toggle Dark Mode' : 'Toggle Light Mode';
    query.setTheme(theme);
  });
}
