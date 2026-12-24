import assert from 'node:assert/strict';
import http from 'node:http';

const isLive = process.argv.includes('--live');
const LOCAL_BASE = 'http://127.0.0.1:8788';

const STANDALONE_FORBIDDEN = ['pallattu-deck', 'docs-content'];

const TARGETS = [
  {
    host: 'pallattu.dev',
    siteId: 'hub',
    titlePart: 'Open-Source TypeScript Analytics',
    canonical: 'https://pallattu.dev/',
    forbiddenBundles: [
      'pallattu-deck',
      'pallattu-table',
      'pallattu-charts',
      'pallattu-ui',
      'pallattu-flow',
      'pallattu-schedule',
      'pallattu-forms',
      'pallattu-query',
      'pallattu-diff',
      'pallattu-ingest',
      'pallattu-export',
      'pallattu-transport',
      'pallattu-layout',
      'pallattu-data',
      'docs-content',
    ],
  },
  {
    host: 'deck.pallattu.dev',
    siteId: 'deck',
    titlePart: 'Pallattu | Zero-Dependency Analytics',
    canonical: 'https://deck.pallattu.dev/',
    forbiddenBundles: [],
  },
  {
    host: 'flow.pallattu.dev',
    siteId: 'flow',
    titlePart: 'Pallattu Flow',
    canonical: 'https://flow.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-ui'],
  },
  {
    host: 'table.pallattu.dev',
    siteId: 'table',
    titlePart: 'Pallattu Table',
    canonical: 'https://table.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'charts.pallattu.dev',
    siteId: 'charts',
    titlePart: 'Pallattu Charts',
    canonical: 'https://charts.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'ui.pallattu.dev',
    siteId: 'ui',
    titlePart: 'Pallattu UI',
    canonical: 'https://ui.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow'],
  },
  {
    host: 'schedule.pallattu.dev',
    siteId: 'schedule',
    titlePart: 'Pallattu Schedule',
    canonical: 'https://schedule.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'forms.pallattu.dev',
    siteId: 'forms',
    titlePart: 'Pallattu Forms',
    canonical: 'https://forms.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'query.pallattu.dev',
    siteId: 'query',
    titlePart: 'Pallattu Query',
    canonical: 'https://query.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'diff.pallattu.dev',
    siteId: 'diff',
    titlePart: 'Pallattu Diff',
    canonical: 'https://diff.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'ingest.pallattu.dev',
    siteId: 'ingest',
    titlePart: 'Pallattu Ingest',
    canonical: 'https://ingest.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'export.pallattu.dev',
    siteId: 'export',
    titlePart: 'Pallattu Export',
    canonical: 'https://export.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'transport.pallattu.dev',
    siteId: 'transport',
    titlePart: 'Pallattu Transport',
    canonical: 'https://transport.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
  {
    host: 'layout.pallattu.dev',
    siteId: 'layout',
    titlePart: 'Pallattu Layout',
    canonical: 'https://layout.pallattu.dev/',
    forbiddenBundles: [...STANDALONE_FORBIDDEN, 'pallattu-table', 'pallattu-charts', 'pallattu-flow', 'pallattu-ui'],
  },
];

function localRequest(siteId, path) {
  const sep = path.includes('?') ? '&' : '?';
  const reqPath = path.startsWith('/assets/') ? path : `${path}${sep}site=${siteId}`;
  return new Promise((resolve, reject) => {
    const req = http.request(
      `${LOCAL_BASE}${reqPath}`,
      { method: 'GET' },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function fetchHost(target, path) {
  if (!isLive) {
    return localRequest(target.siteId, path);
  }
  const maxAttempts = 6;
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`https://${target.host}${path}`, { redirect: 'manual' });
      const body = await res.text();
      const headers = {};
      res.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
      return { status: res.status, headers, body };
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }
  throw lastErr;
}

function extractAssets(html) {
  const refs = new Set();
  const re = /(?:src|href)="(\/assets\/[^"]+)"/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    refs.add(match[1]);
  }
  return Array.from(refs);
}

async function waitForLocalReady() {
  if (isLive) return;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const res = await localRequest('hub', '/robots.txt');
      if (res.status === 200) return;
    } catch {
      // Retry until wrangler dev binds the port
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for local sites worker at ${LOCAL_BASE}`);
}

async function main() {
  await waitForLocalReady();

  for (const target of TARGETS) {
    const home = await fetchHost(target, '/');
    assert.equal(home.status, 200, `${target.host}/ expected 200, got ${home.status}`);
    assert.match(
      String(home.headers['content-type'] ?? ''),
      /text\/html/i,
      `${target.host}/ expected text/html content-type`
    );
    assert.ok(
      home.body.includes(target.titlePart),
      `${target.host}/ missing expected title text: ${target.titlePart}`
    );
    assert.ok(
      home.body.includes(`href="${target.canonical}"`),
      `${target.host}/ missing expected canonical link: ${target.canonical}`
    );

    const assets = extractAssets(home.body);
    assert.ok(assets.length > 0, `${target.host}/ expected /assets/* references`);
    for (const assetPath of assets) {
      const assetRes = await fetchHost(target, assetPath);
      assert.equal(
        assetRes.status,
        200,
        `${target.host}${assetPath} expected 200, got ${assetRes.status}`
      );
    }

    for (const forbidden of target.forbiddenBundles) {
      assert.ok(
        !assets.some((assetPath) => assetPath.includes(forbidden)),
        `${target.host}/ unexpectedly references forbidden bundle "${forbidden}"`
      );
    }

    const robots = await fetchHost(target, '/robots.txt');
    assert.equal(robots.status, 200, `${target.host}/robots.txt expected 200`);
    assert.ok(
      robots.body.includes(`Sitemap: ${target.canonical}sitemap.xml`),
      `${target.host}/robots.txt missing matching sitemap URL`
    );

    const sitemap = await fetchHost(target, '/sitemap.xml');
    assert.equal(sitemap.status, 200, `${target.host}/sitemap.xml expected 200`);
    assert.ok(
      sitemap.body.includes(`<loc>${target.canonical}</loc>`),
      `${target.host}/sitemap.xml missing matching loc URL`
    );

    const missing = await fetchHost(target, '/nonexistent-route');
    assert.equal(missing.status, 404, `${target.host}/nonexistent-route expected 404`);

    console.log(`PASS ${target.host} (${assets.length} assets verified)`);
  }

  if (isLive) {
    for (const id of ['flow', 'table', 'charts', 'ui']) {
      const redirectRes = await fetchHost(TARGETS[1], `/sites/${id}/`);
      assert.equal(
        redirectRes.status,
        301,
        `deck.pallattu.dev/sites/${id}/ expected 301, got ${redirectRes.status}`
      );
      assert.equal(
        redirectRes.headers.location,
        `https://${id}.pallattu.dev/`,
        `deck.pallattu.dev/sites/${id}/ expected redirect to https://${id}.pallattu.dev/`
      );
    }
    console.log('PASS canonical redirects for /sites/flow, /sites/table, /sites/charts, /sites/ui');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
