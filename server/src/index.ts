import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from '@couple-kitchen/shared';
import { RoomManager, type ManagedRoom } from './roomManager.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function getLanIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

export interface GameServerOptions {
  port?: number;
  staticDir?: string;
  quiet?: boolean;
}

export function createGameServer(opts: GameServerOptions = {}) {
  const defaultStatic = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../client/dist'
  );
  const staticDir = opts.staticDir ?? defaultStatic;
  const port = opts.port ?? Number(process.env.PORT ?? 3001);
  const quiet = opts.quiet ?? false;

  const roomManager = new RoomManager();
  const sockets = new Map<string, WebSocket>();
  let nextConnId = 1;

  function send(ws: WebSocket | undefined, msg: ServerMessage): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(msg));
  }

  function broadcastRoom(room: ManagedRoom, msg: ServerMessage): void {
    for (const id of roomManager.getConnectedConnIds(room)) {
      send(sockets.get(id), msg);
    }
  }

  const httpServer = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    if (reqUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, rooms: roomManager.getRoomCount() }));
      return;
    }

    if (!fs.existsSync(staticDir)) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Couple Kitchen WebSocket server running (client build not found; run Vite dev server).');
      return;
    }

    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/') relPath = '/index.html';
    const candidate = path.resolve(staticDir, `.${relPath}`);
    const safePath = candidate.startsWith(staticDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(staticDir, 'index.html');

    const ext = path.extname(safePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
    fs.createReadStream(safePath).pipe(res);
  });

  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const connId = `c_${nextConnId++}`;
    sockets.set(connId, ws);

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        send(ws, { type: 'error', message: '消息格式错误' });
        return;
      }

      switch (msg.type) {
        case 'create_room': {
          const created = roomManager.createRoom(connId, msg.nickname, msg.appearance);
          send(ws, {
            type: 'joined',
            room: roomManager.toRoomState(created.room),
            seat: created.seat,
            playerToken: created.playerToken,
          });
          break;
        }
        case 'join_room': {
          const joined = roomManager.joinRoom(
            msg.code,
            connId,
            msg.nickname,
            msg.appearance,
            msg.reconnectToken
          );
          if (!joined.ok) {
            send(ws, { type: 'error', message: joined.error });
            return;
          }
          const state = roomManager.toRoomState(joined.room);
          send(ws, {
            type: 'joined',
            room: state,
            seat: joined.seat,
            playerToken: joined.playerToken,
          });
          broadcastRoom(joined.room, { type: 'room_state', room: state });
          if (joined.reconnected && joined.room.simulation) {
            send(ws, {
              type: 'snapshot',
              snapshot: joined.room.simulation.getSnapshot(),
              events: [],
            });
          }
          break;
        }
        case 'update_profile': {
          const res = roomManager.updateProfile(connId, msg.nickname, msg.appearance);
          if (res.ok) broadcastRoom(res.room, { type: 'room_state', room: roomManager.toRoomState(res.room) });
          break;
        }
        case 'select_level': {
          const res = roomManager.selectLevel(connId, msg.levelId);
          if (!res.ok) send(ws, { type: 'error', message: res.error });
          else broadcastRoom(res.room, { type: 'room_state', room: roomManager.toRoomState(res.room) });
          break;
        }
        case 'set_ready': {
          const res = roomManager.setReady(connId, msg.ready);
          if (res.ok) broadcastRoom(res.room, { type: 'room_state', room: roomManager.toRoomState(res.room) });
          break;
        }
        case 'start_match': {
          const res = roomManager.startMatch(connId, msg.soloPractice);
          if (!res.ok) {
            send(ws, { type: 'error', message: res.error });
            return;
          }
          broadcastRoom(res.room, { type: 'room_state', room: roomManager.toRoomState(res.room) });
          if (res.room.simulation) {
            broadcastRoom(res.room, {
              type: 'snapshot',
              snapshot: res.room.simulation.getSnapshot(),
              events: [],
            });
          }
          break;
        }
        case 'input': {
          roomManager.handleInput(connId, msg.input);
          break;
        }
        case 'end_match_early': {
          const res = roomManager.endMatchEarly(connId);
          if (res.ok) broadcastRoom(res.room, { type: 'room_state', room: roomManager.toRoomState(res.room) });
          break;
        }
        case 'return_to_lobby': {
          const res = roomManager.returnToLobby(connId);
          if (res.ok) broadcastRoom(res.room, { type: 'room_state', room: roomManager.toRoomState(res.room) });
          break;
        }
        case 'leave_room': {
          const room = roomManager.leaveRoom(connId);
          if (room) broadcastRoom(room, { type: 'room_state', room: roomManager.toRoomState(room) });
          break;
        }
      }
    });

    ws.on('close', () => {
      sockets.delete(connId);
      const room = roomManager.handleDisconnect(connId);
      if (room) {
        broadcastRoom(room, { type: 'room_state', room: roomManager.toRoomState(room) });
      }
    });
  });

  const TICK_HZ = 30;
  const DT = 1 / TICK_HZ;
  let tickTimer: NodeJS.Timeout | null = null;

  return {
    start(): Promise<{ port: number; close: () => Promise<void> }> {
      return new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, '0.0.0.0', () => {
          const addr = httpServer.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : port;

          tickTimer = setInterval(() => {
            const updates = roomManager.tickAll(DT, Date.now());
            for (const u of updates) {
              if (u.roomStateChanged) {
                broadcastRoom(u.room, {
                  type: 'room_state',
                  room: roomManager.toRoomState(u.room),
                });
              }
              if (u.snapshot) {
                broadcastRoom(u.room, {
                  type: 'snapshot',
                  snapshot: u.snapshot,
                  events: u.events ?? [],
                });
              }
              if (u.summary) {
                broadcastRoom(u.room, {
                  type: 'match_summary',
                  summary: u.summary,
                  room: roomManager.toRoomState(u.room),
                });
              }
            }
          }, Math.round(1000 / TICK_HZ));

          if (!quiet) {
            console.log(`\n🍳 《情侣分手厨房》联机服务已启动！`);
            console.log(`   本机访问: http://localhost:${boundPort}`);
            for (const ip of getLanIps()) {
              console.log(`   手机同Wi-Fi访问: http://${ip}:${boundPort}`);
            }
            console.log('');
          }

          resolve({
            port: boundPort,
            close: () =>
              new Promise<void>((resClose) => {
                if (tickTimer) {
                  clearInterval(tickTimer);
                  tickTimer = null;
                }
                for (const s of sockets.values()) s.terminate();
                sockets.clear();
                wss.close(() => httpServer.close(() => resClose()));
              }),
          });
        });
      });
    },
  };
}

// Auto-start only when executed directly as entrypoint
const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  createGameServer().start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
