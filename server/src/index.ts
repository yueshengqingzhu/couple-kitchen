import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  packSnapshotForWire,
  type ChefAppearance,
  type ClientMessage,
  type EmoteId,
  type PlayerInput,
  type ServerMessage,
} from '@couple-kitchen/shared';
import { RoomManager, type ManagedRoom } from './roomManager.js';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseAppearance(v: unknown): ChefAppearance | null {
  if (!isRecord(v)) return null;
  if (typeof v.color !== 'string' || typeof v.hat !== 'string') return null;
  return { color: v.color as ChefAppearance['color'], hat: v.hat as ChefAppearance['hat'] };
}

function clampUnit(n: unknown): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return Math.max(-1, Math.min(1, n));
}

function parseEmote(v: unknown): EmoteId | null {
  if (v === 1 || v === 2 || v === 3 || v === 4 || v === 5) return v;
  return null;
}

function parseClientMessage(raw: unknown): ClientMessage | null {
  if (!isRecord(raw) || typeof raw.type !== 'string') return null;
  switch (raw.type) {
    case 'create_room': {
      const appearance = parseAppearance(raw.appearance);
      if (typeof raw.nickname !== 'string' || !appearance) return null;
      return { type: 'create_room', nickname: raw.nickname, appearance };
    }
    case 'join_room': {
      const appearance = parseAppearance(raw.appearance);
      if (typeof raw.code !== 'string' || typeof raw.nickname !== 'string' || !appearance) return null;
      const reconnectToken = typeof raw.reconnectToken === 'string' ? raw.reconnectToken : undefined;
      return { type: 'join_room', code: raw.code, nickname: raw.nickname, appearance, reconnectToken };
    }
    case 'update_profile': {
      const appearance = parseAppearance(raw.appearance);
      if (typeof raw.nickname !== 'string' || !appearance) return null;
      return { type: 'update_profile', nickname: raw.nickname, appearance };
    }
    case 'select_level': {
      if (typeof raw.levelId !== 'number' || !Number.isInteger(raw.levelId)) return null;
      return { type: 'select_level', levelId: raw.levelId };
    }
    case 'select_difficulty': {
      if (raw.difficulty !== 'sweet' && raw.difficulty !== 'normal' && raw.difficulty !== 'chaos') return null;
      return { type: 'select_difficulty', difficulty: raw.difficulty };
    }
    case 'set_ready': {
      if (typeof raw.ready !== 'boolean') return null;
      return { type: 'set_ready', ready: raw.ready };
    }
    case 'start_match': {
      return { type: 'start_match', soloPractice: Boolean(raw.soloPractice) };
    }
    case 'input': {
      if (!isRecord(raw.input)) return null;
      const rawSeq = raw.input.seq;
      const seq =
        typeof rawSeq === 'number' && Number.isInteger(rawSeq) && rawSeq > 0 ? rawSeq : undefined;
      const inp: PlayerInput = {
        seq,
        moveX: clampUnit(raw.input.moveX),
        moveY: clampUnit(raw.input.moveY),
        interactPressed: Boolean(raw.input.interactPressed),
        dashThrowPressed: Boolean(raw.input.dashThrowPressed),
        switchChefPressed: Boolean(raw.input.switchChefPressed),
        emoteId: parseEmote(raw.input.emoteId),
      };
      return { type: 'input', input: inp };
    }
    case 'end_match_early':
    case 'return_to_lobby':
    case 'leave_room':
      return { type: raw.type };
    default:
      return null;
  }
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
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
    if (msg.type === 'snapshot') {
      ws.send(JSON.stringify({ type: 'snapshot', snapshot: packSnapshotForWire(msg.snapshot), events: msg.events }));
      return;
    }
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

    let relPath: string;
    try {
      relPath = decodeURIComponent(reqUrl.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }
    if (relPath === '/') relPath = '/index.html';
    const candidate = path.resolve(staticDir, `.${relPath}`);
    const inStaticDir = candidate === staticDir || candidate.startsWith(staticDir + path.sep);
    const existsFile = inStaticDir && fs.existsSync(candidate) && fs.statSync(candidate).isFile();
    if (!existsFile && relPath.startsWith('/assets/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Asset not found');
      return;
    }
    const safePath = existsFile ? candidate : path.join(staticDir, 'index.html');

    const ext = path.extname(safePath);
    const headers: Record<string, string> = {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
    };
    if (ext === '.html') {
      headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
      headers['Pragma'] = 'no-cache';
      headers['Expires'] = '0';
    } else if (relPath.startsWith('/assets/kaykit/') || relPath.startsWith('/assets/kenney/')) {
      headers['Cache-Control'] = 'public, max-age=86400';
    } else if (relPath.startsWith('/assets/')) {
      headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    }
    res.writeHead(200, headers);
    fs.createReadStream(safePath).pipe(res);
  });

  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 16 * 1024,
    perMessageDeflate: false,
  });
  const aliveSockets = new Set<string>();

  wss.on('connection', (ws) => {
    const connId = `c_${nextConnId++}`;
    sockets.set(connId, ws);
    aliveSockets.add(connId);

    ws.on('pong', () => {
      aliveSockets.add(connId);
    });
    ws.on('error', () => {
      // handled by close
    });

    ws.on('message', (raw) => {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(raw.toString());
      } catch {
        send(ws, { type: 'error', message: '消息格式错误' });
        return;
      }
      const msg = parseClientMessage(parsedJson);
      if (!msg) {
        send(ws, { type: 'error', message: '请求参数无效' });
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
          if (joined.replacedConnId) {
            const oldWs = sockets.get(joined.replacedConnId);
            sockets.delete(joined.replacedConnId);
            aliveSockets.delete(joined.replacedConnId);
            oldWs?.terminate();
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
        case 'select_difficulty': {
          const res = roomManager.selectDifficulty(connId, msg.difficulty);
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
      aliveSockets.delete(connId);
      const room = roomManager.handleDisconnect(connId);
      if (room) {
        broadcastRoom(room, { type: 'room_state', room: roomManager.toRoomState(room) });
      }
    });
  });

  const TICK_HZ = 30;
  const DT = 1 / TICK_HZ;
  let tickTimer: NodeJS.Timeout | null = null;
  let heartbeatTimer: NodeJS.Timeout | null = null;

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

          heartbeatTimer = setInterval(() => {
            for (const [id, sock] of sockets.entries()) {
              if (!aliveSockets.has(id)) {
                sock.terminate();
                continue;
              }
              aliveSockets.delete(id);
              if (sock.readyState === WebSocket.OPEN) sock.ping();
            }
          }, 10_000);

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
                if (heartbeatTimer) {
                  clearInterval(heartbeatTimer);
                  heartbeatTimer = null;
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
