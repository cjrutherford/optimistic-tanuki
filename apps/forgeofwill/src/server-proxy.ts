import type { Options } from 'http-proxy-middleware';

export function createApiProxyOptions(gatewayUrl: string): Options {
  return {
    target: `${gatewayUrl}/api`,
    ws: false,
    changeOrigin: false,
    xfwd: true,
  };
}

export function createSocketIoProxyOptions(gatewayWsUrl: string): Options {
  return {
    target: gatewayWsUrl,
    // Upgrade listeners see the original URL, outside the Express mount.
    pathFilter: (path) => path.startsWith('/socket.io'),
    ws: true,
    changeOrigin: true,
    xfwd: true,
  };
}
