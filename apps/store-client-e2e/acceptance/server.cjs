const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const port = Number(process.env.STORE_ACCEPTANCE_PORT || 18185);
const catalogId = 'p02-fixture';
const picture =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#446688"/></svg>'
  ).toString('base64');
const products = [
  {
    id: 'p02-desk',
    name: 'Adjustable workshop desk with a deliberately long product name',
    description: 'P02 deterministic catalog fixture',
    priceCents: 12999,
    stock: 5,
    type: 'physical',
    active: true,
    imageUrl: picture,
    catalogId,
  },
  {
    id: 'p02-lamp',
    name: 'Workshop lamp',
    priceCents: 2599,
    stock: 3,
    type: 'physical',
    active: true,
    imageUrl: picture,
    catalogId,
  },
  {
    id: 'p02-empty',
    name: 'Unavailable fixture product',
    priceCents: 899,
    stock: 0,
    type: 'physical',
    active: true,
    imageUrl: picture,
    catalogId,
  },
];
const forbidden = [];
const api = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://fixture');
  res.setHeader('content-type', 'application/json');
  if (url.pathname === '/api/store/checkout/available')
    return res.end(JSON.stringify({ enabled: false }));
  if (url.pathname === '/api/store/products')
    return res.end(
      JSON.stringify(
        url.searchParams.get('catalogId') === catalogId ? products : []
      )
    );
  if (url.pathname === '/api/acceptance/forbidden-requests')
    return res.end(JSON.stringify(forbidden));
  if (/\/orders|\/payments/.test(url.pathname)) {
    forbidden.push({ method: req.method, path: url.pathname });
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'No purchases in P02 acceptance' }));
  }
  // Optional diagnostics/registry endpoints do not call any real platform service.
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Fixture endpoint unavailable' }));
});
(async () => {
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const child = spawn(
    process.execPath,
    [path.resolve('dist/apps/store-client/server/server.mjs')],
    {
      env: {
        ...process.env,
        PORT: String(port),
        GATEWAY_URL: 'http://127.0.0.1:' + api.address().port,
      },
      stdio: 'inherit',
    }
  );
  const stop = () => {
    child.kill('SIGTERM');
    api.close();
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  child.once('exit', (code) => {
    api.close();
    process.exitCode = code || 0;
  });
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
