import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import WebSocket from 'ws';
import { createGameServer } from '../src/index';
import type { ClientMessage, ServerMessage } from '@couple-kitchen/shared';

function connectWs(url: string): Promise<{
  ws: WebSocket;
  send: (msg: ClientMessage) => void;
  waitFor: <T extends ServerMessage['type']>(
    type: T,
    pred?: (m: Extract<ServerMessage, { type: T }>) => boolean
  ) => Promise<Extract<ServerMessage, { type: T }>>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: ServerMessage[] = [];
    const listeners: Array<(m: ServerMessage) => void> = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      queue.push(msg);
      for (const fn of [...listeners]) fn(msg);
    });

    ws.on('open', () => {
      resolve({
        ws,
        send: (msg) => ws.send(JSON.stringify(msg)),
        waitFor: (type, pred) =>
          new Promise((res, rej) => {
            const check = (m: ServerMessage) => {
              if (m.type === type && (!pred || pred(m as never))) {
                const idx = listeners.indexOf(check);
                if (idx !== -1) listeners.splice(idx, 1);
                clearTimeout(timer);
                res(m as never);
              }
            };
            const timer = setTimeout(() => rej(new Error(`Timeout waiting for ${type}`)), 4000);
            for (const existing of queue) {
              if (existing.type === type && (!pred || pred(existing as never))) {
                clearTimeout(timer);
                res(existing as never);
                return;
              }
            }
            listeners.push(check);
          }),
      });
    });
    ws.on('error', reject);
  });
}

describe('WebSocket game server integration', () => {
  let closeServer: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeServer) {
      await closeServer();
      closeServer = null;
    }
  });

  it('syncs room creation, join, start, live snapshots, and emote bubbles across 2 ws clients', async () => {
    const server = createGameServer({ port: 0, quiet: true });
    const started = await server.start();
    closeServer = started.close;

    const wsUrl = `ws://127.0.0.1:${started.port}/ws`;
    const c1 = await connectWs(wsUrl);
    const c2 = await connectWs(wsUrl);

    c1.send({
      type: 'create_room',
      nickname: '小甜',
      appearance: { color: '#ff7b7b', hat: 'cat_ears' },
    });
    const joined1 = await c1.waitFor('joined');
    const code = joined1.room.code;

    c2.send({
      type: 'join_room',
      code,
      nickname: '小憨',
      appearance: { color: '#6ec6ff', hat: 'chef_hat' },
    });
    await c2.waitFor('joined');

    c1.send({ type: 'set_ready', ready: true });
    c2.send({ type: 'set_ready', ready: true });
    await c1.waitFor('room_state', (m) => m.room.players.every((p) => p.ready));

    c1.send({ type: 'start_match', soloPractice: false });
    await c1.waitFor('snapshot');
    await c2.waitFor('snapshot');

    c1.send({
      type: 'input',
      input: { moveX: 0, moveY: 0, interactPressed: false, dashThrowPressed: false, emoteId: 5 },
    });
    const emoteSnap = await c2.waitFor('snapshot', (m) => m.snapshot.chefs[0].emote?.emoteId === 5);
    expect(emoteSnap.snapshot.chefs[0].emote?.emoteId).toBe(5);

    c1.ws.close();
    c2.ws.close();
  });

  it('rejects malformed WS payloads and malformed HTTP URI without crashing the server (Review #2)', async () => {
    const server = createGameServer({ port: 0, quiet: true });
    const started = await server.start();
    closeServer = started.close;

    // Malformed percent encoding should return 400, not crash Node
    const badHttp = await fetch(`http://127.0.0.1:${started.port}/%E0%A4%A`);
    expect(badHttp.status).toBe(400);

    const wsUrl = `ws://127.0.0.1:${started.port}/ws`;
    const c1 = await connectWs(wsUrl);
    // Malformed create_room with non-string nickname / invalid appearance
    c1.ws.send(JSON.stringify({ type: 'create_room', nickname: 123, appearance: null }));
    const err1 = await c1.waitFor('error');
    expect(err1.message).toBeTruthy();

    // Valid room + malformed input (NaN moveX, invalid emoteId: 99) must not crash tick loop
    c1.send({
      type: 'create_room',
      nickname: '正常厨',
      appearance: { color: '#ff7b7b', hat: 'chef_hat' },
    });
    await c1.waitFor('joined');
    c1.send({ type: 'start_match', soloPractice: true });
    await c1.waitFor('snapshot');
    c1.ws.send(JSON.stringify({ type: 'input', input: { moveX: null, moveY: 'bad', emoteId: 99 } }));

    // Server stays alive and healthy
    const health = await fetch(`http://127.0.0.1:${started.port}/health`);
    expect(health.status).toBe(200);
    c1.ws.close();
  });

  it('serves index.html with no-cache headers so mobile browsers/WeChat always pick up new deploys', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'couple-kitchen-cache-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'index.html'), '<!doctype html><html><body>ok</body></html>');
      fs.mkdirSync(path.join(tmpDir, 'assets', 'kaykit'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'assets', 'index-abc123.js'), 'console.log(1);');
      fs.writeFileSync(path.join(tmpDir, 'assets', 'kaykit', 'table.gltf'), '{}');

      const server = createGameServer({ port: 0, staticDir: tmpDir, quiet: true });
      const started = await server.start();
      closeServer = started.close;

      for (const route of ['/', '/index.html', '/room/ABC123']) {
        const res = await fetch(`http://127.0.0.1:${started.port}${route}`);
        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate');
        expect(res.headers.get('pragma')).toBe('no-cache');
        expect(res.headers.get('expires')).toBe('0');
      }

      const bundleRes = await fetch(`http://127.0.0.1:${started.port}/assets/index-abc123.js`);
      expect(bundleRes.status).toBe(200);
      expect(bundleRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

      const gltfRes = await fetch(`http://127.0.0.1:${started.port}/assets/kaykit/table.gltf`);
      expect(gltfRes.status).toBe(200);
      expect(gltfRes.headers.get('cache-control')).toBe('public, max-age=86400');
    } finally {
      if (closeServer) {
        await closeServer();
        closeServer = null;
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
