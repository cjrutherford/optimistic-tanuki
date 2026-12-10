// The deletion verifier permits loopback HTTP origins. Relay each real browser
// container into the Auth namespace without fabricating boundary responses.
const http = require('node:http');
for (const [port, hostname] of [
  [8080, 'client-interface'],
  [8081, 'forgeofwill-client-interface'],
  [8087, 'local-hub'],
]) {
  http
    .createServer((request, response) => {
      if (
        request.method !== 'GET' ||
        request.url !== '/assets/browser-session-boundary.json'
      ) {
        response.writeHead(404).end();
        return;
      }
      const upstream = http.get(
        { hostname, port: 4000, path: request.url },
        (result) => {
          response.writeHead(result.statusCode, {
            'content-type': 'application/json',
          });
          result.pipe(response);
        }
      );
      upstream.setTimeout(4000, () => upstream.destroy());
      upstream.on('error', () => {
        if (!response.headersSent) response.writeHead(503);
        response.end();
      });
      response.on('close', () => upstream.destroy());
    })
    .listen(port, '127.0.0.1');
}
