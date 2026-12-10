import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import {
  createApiProxyOptions,
  createSocketIoProxyOptions,
} from '../../apps/forgeofwill/src/server-proxy.ts';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

test(
  'Forge upgrades and acknowledges chat after API traffic on a separate upstream',
  { timeout: 10000 },
  async (t) => {
    const api = createServer((_request, response) => response.end('healthy'));
    api.on('upgrade', (_request, socket) => {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    });
    const chat = createServer();
    const sockets = new Server(chat);
    sockets.of('/chat').on('connection', (socket) => {
      socket.on('probe', (acknowledge) => acknowledge('received'));
    });
    const frontend = createServer();
    let client;
    t.after(() => {
      client?.disconnect();
      sockets.close();
      for (const server of [frontend, api, chat]) {
        server.closeAllConnections();
        server.close();
      }
    });
    const apiUrl = await listen(api);
    const chatUrl = await listen(chat);
    const app = express();
    app.use(createProxyMiddleware(createSocketIoProxyOptions(chatUrl)));
    app.use('/api', createProxyMiddleware(createApiProxyOptions(apiUrl)));
    frontend.on('request', app);
    const url = await listen(frontend);
    assert.equal(await (await fetch(`${url}/api/health`)).text(), 'healthy');
    client = io(`${url}/chat`, {
      transports: ['polling', 'websocket'],
      reconnection: false,
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Chat upgrade timed out')),
        5000
      );
      client.on('connect_error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      client.io.engine.on('upgrade', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    assert.equal(client.io.engine.transport.name, 'websocket');
    const result = await client.timeout(2000).emitWithAck('probe');
    assert.equal(result, 'received');
  }
);
