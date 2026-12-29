import { randomBytes } from 'node:crypto';
import {
  KitchenSimulation,
  getLevelById,
  type ApronColor,
  type ChefAppearance,
  type DifficultyMode,
  type GameEvent,
  type GameSnapshot,
  type HatStyle,
  type LobbyPlayer,
  type MatchSummary,
  type PlayerInput,
  type RoomPhase,
  type RoomState,
} from '@couple-kitchen/shared';

const VALID_COLORS = new Set<ApronColor>(['#ff7b7b', '#6ec6ff', '#ffd166', '#95d5b2', '#c792ea', '#ff9f68']);
const VALID_HATS = new Set<HatStyle>(['chef_hat', 'cat_ears', 'bear_ears', 'shiba', 'penguin', 'bow']);

function sanitizeAppearance(raw: ChefAppearance | null | undefined): ChefAppearance {
  const color = raw && VALID_COLORS.has(raw.color) ? raw.color : '#ff7b7b';
  const hat = raw && VALID_HATS.has(raw.hat) ? raw.hat : 'chef_hat';
  return { color, hat };
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAUSE_GRACE_SEC = 30;
const RESUME_COUNTDOWN_SEC = 3;
const IDLE_GC_MS = 60_000;

export interface SeatSlot {
  seat: 0 | 1;
  connId: string | null;
  token: string;
  nickname: string;
  appearance: ChefAppearance;
  ready: boolean;
  connected: boolean;
  disconnectedAtMs: number | null;
}

export interface ManagedRoom {
  code: string;
  phase: RoomPhase;
  levelId: number;
  difficulty: DifficultyMode;
  hostSeat: 0 | 1;
  soloMode: boolean;
  seats: [SeatSlot | null, SeatSlot | null];
  simulation: KitchenSimulation | null;
  pauseRemainingSec: number;
  resumeCountdownSec: number;
  disconnectedName?: string;
  lastActivityMs: number;
  snapshotCounter: number;
}

export type JoinResult =
  | {
      ok: true;
      room: ManagedRoom;
      seat: 0 | 1;
      playerToken: string;
      reconnected: boolean;
      replacedConnId?: string;
    }
  | { ok: false; error: string };

export type ActionResult = { ok: true; room: ManagedRoom } | { ok: false; error: string };

export interface RoomTickUpdate {
  room: ManagedRoom;
  roomStateChanged: boolean;
  snapshot?: GameSnapshot;
  events?: GameEvent[];
  summary?: MatchSummary;
}

function makeCode(existing: Set<string>): string {
  for (let tries = 0; tries < 100; tries++) {
    let code = '';
    const bytes = randomBytes(4);
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!existing.has(code)) return code;
  }
  return `K${Date.now().toString(36).slice(-3).toUpperCase()}`;
}

function makeToken(): string {
  return randomBytes(16).toString('hex');
}

function sanitizeNickname(raw: string, fallback: string): string {
  const trimmed = raw.trim().slice(0, 12);
  return trimmed.length > 0 ? trimmed : fallback;
}

export class RoomManager {
  private rooms = new Map<string, ManagedRoom>();
  private connToRoom = new Map<string, { code: string; seat: 0 | 1 }>();

  getRoom(code: string): ManagedRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  getRoomByConn(connId: string): { room: ManagedRoom; seat: 0 | 1 } | undefined {
    const ref = this.connToRoom.get(connId);
    if (!ref) return undefined;
    const room = this.rooms.get(ref.code);
    if (!room) {
      this.connToRoom.delete(connId);
      return undefined;
    }
    return { room, seat: ref.seat };
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getConnectedConnIds(room: ManagedRoom): string[] {
    const ids: string[] = [];
    for (const s of room.seats) {
      if (s && s.connected && s.connId) ids.push(s.connId);
    }
    return ids;
  }

  toRoomState(room: ManagedRoom): RoomState {
    const players: LobbyPlayer[] = [];
    for (const s of room.seats) {
      if (!s) continue;
      players.push({
        seat: s.seat,
        nickname: s.nickname,
        appearance: { ...s.appearance },
        ready: s.ready,
        connected: s.connected,
      });
    }
    return {
      code: room.code,
      phase: room.phase,
      levelId: room.levelId,
      difficulty: room.difficulty,
      hostSeat: room.hostSeat,
      soloMode: room.soloMode,
      players,
      pauseRemainingSec: Math.max(0, room.pauseRemainingSec),
      resumeCountdownSec: Math.max(0, room.resumeCountdownSec),
      disconnectedName: room.disconnectedName,
    };
  }

  getRoomState(code: string): RoomState | undefined {
    const room = this.getRoom(code);
    return room ? this.toRoomState(room) : undefined;
  }

  createRoom(
    connId: string,
    nickname: string,
    appearance: ChefAppearance,
    nowMs = Date.now()
  ): { room: ManagedRoom; seat: 0; playerToken: string } {
    this.leaveRoom(connId, nowMs);
    const code = makeCode(new Set(this.rooms.keys()));
    const token = makeToken();
    const slot: SeatSlot = {
      seat: 0,
      connId,
      token,
      nickname: sanitizeNickname(nickname, '主厨一号'),
      appearance: sanitizeAppearance(appearance),
      ready: false,
      connected: true,
      disconnectedAtMs: null,
    };
    const room: ManagedRoom = {
      code,
      phase: 'lobby',
      levelId: 1,
      difficulty: 'normal',
      hostSeat: 0,
      soloMode: false,
      seats: [slot, null],
      simulation: null,
      pauseRemainingSec: 0,
      resumeCountdownSec: 0,
      lastActivityMs: nowMs,
      snapshotCounter: 0,
    };
    this.rooms.set(code, room);
    this.connToRoom.set(connId, { code, seat: 0 });
    return { room, seat: 0, playerToken: token };
  }

  joinRoom(
    rawCode: string,
    connId: string,
    nickname: string,
    appearance: ChefAppearance,
    reconnectToken?: string,
    nowMs = Date.now()
  ): JoinResult {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: '找不到这个房间号，请检查是否输入正确' };
    }

    // Reconnection path
    if (reconnectToken) {
      const existing = room.seats.find((s) => s && s.token === reconnectToken);
      if (existing) {
        const replacedConnId =
          existing.connId && existing.connId !== connId ? existing.connId : undefined;
        if (replacedConnId) {
          this.connToRoom.delete(replacedConnId);
        }
        existing.connId = connId;
        existing.connected = true;
        existing.disconnectedAtMs = null;
        this.connToRoom.set(connId, { code: room.code, seat: existing.seat });
        room.lastActivityMs = nowMs;

        const allConnected = room.seats.every((s) => !s || s.connected);
        if (room.phase === 'paused') {
          if (allConnected) {
            room.phase = 'resuming';
            room.resumeCountdownSec = RESUME_COUNTDOWN_SEC;
            room.pauseRemainingSec = 0;
            room.disconnectedName = undefined;
          } else {
            room.disconnectedName = room.seats.find((s) => s && !s.connected)?.nickname;
          }
        }
        return {
          ok: true,
          room,
          seat: existing.seat,
          playerToken: existing.token,
          reconnected: true,
          replacedConnId,
        };
      }
    }

    if (room.phase !== 'lobby' && room.phase !== 'finished') {
      return { ok: false, error: '该厨房正在营业中，请稍后再加入' };
    }

    const freeSeat: 0 | 1 | null = room.seats[0] === null ? 0 : room.seats[1] === null ? 1 : null;
    if (freeSeat === null) {
      return { ok: false, error: '房间已满，换个房间号吧' };
    }

    this.leaveRoom(connId, nowMs);
    const token = makeToken();
    room.seats[freeSeat] = {
      seat: freeSeat,
      connId,
      token,
      nickname: sanitizeNickname(nickname, freeSeat === 0 ? '主厨一号' : '主厨二号'),
      appearance: sanitizeAppearance(appearance),
      ready: false,
      connected: true,
      disconnectedAtMs: null,
    };
    room.lastActivityMs = nowMs;
    this.connToRoom.set(connId, { code: room.code, seat: freeSeat });
    return { ok: true, room, seat: freeSeat, playerToken: token, reconnected: false };
  }

  updateProfile(connId: string, nickname: string, appearance: ChefAppearance): ActionResult {
    const found = this.getRoomByConn(connId);
    if (!found) return { ok: false, error: '未加入房间' };
    const slot = found.room.seats[found.seat];
    if (!slot) return { ok: false, error: '座位无效' };
    slot.nickname = sanitizeNickname(nickname, found.seat === 0 ? '主厨一号' : '主厨二号');
    slot.appearance = sanitizeAppearance(appearance);
    return { ok: true, room: found.room };
  }

  selectLevel(connId: string, levelId: number): ActionResult {
    const found = this.getRoomByConn(connId);
    if (!found) return { ok: false, error: '未加入房间' };
    if (found.seat !== found.room.hostSeat) {
      return { ok: false, error: '只有房主可以切换关卡' };
    }
    if (!getLevelById(levelId)) {
      return { ok: false, error: '关卡不存在' };
    }
    found.room.levelId = levelId;
    return { ok: true, room: found.room };
  }

  selectDifficulty(connId: string, difficulty: DifficultyMode): ActionResult {
    const found = this.getRoomByConn(connId);
    if (!found) return { ok: false, error: '未加入房间' };
    if (found.seat !== found.room.hostSeat) {
      return { ok: false, error: '只有房主可以切换难度模式' };
    }
    if (difficulty !== 'sweet' && difficulty !== 'normal' && difficulty !== 'chaos') {
      return { ok: false, error: '难度模式无效' };
    }
    found.room.difficulty = difficulty;
    return { ok: true, room: found.room };
  }

  setReady(connId: string, ready: boolean): ActionResult {
    const found = this.getRoomByConn(connId);
    if (!found) return { ok: false, error: '未加入房间' };
    const slot = found.room.seats[found.seat];
    if (!slot) return { ok: false, error: '座位无效' };
    slot.ready = ready;
    return { ok: true, room: found.room };
  }

  startMatch(connId: string, soloPractice = false, nowMs = Date.now()): ActionResult {
    const found = this.getRoomByConn(connId);
    if (!found) return { ok: false, error: '未加入房间' };
    const { room, seat } = found;
    if (seat !== room.hostSeat) {
      return { ok: false, error: '请等待房主开始营业' };
    }
    if (room.phase !== 'lobby' && room.phase !== 'finished') {
      return { ok: false, error: '厨房已经在营业中' };
    }

    const level = getLevelById(room.levelId);
    if (!level) return { ok: false, error: '关卡配置无效' };

    const activeSeats = room.seats.filter((s): s is SeatSlot => s !== null && s.connected);
    if (soloPractice) {
      const host = room.seats[room.hostSeat];
      if (!host) return { ok: false, error: '房主不在线' };
      const partnerAppearance: ChefAppearance = {
        color: host.appearance.color === '#6ec6ff' ? '#ff7b7b' : '#6ec6ff',
        hat: host.appearance.hat === 'shiba' ? 'cat_ears' : 'shiba',
      };
      room.soloMode = true;
      room.simulation = new KitchenSimulation(
        level,
        [
          { seat: 0, nickname: host.nickname, appearance: host.appearance },
          { seat: 1, nickname: `${host.nickname}(分身)`, appearance: partnerAppearance },
        ],
        { soloMode: true, difficulty: room.difficulty }
      );
    } else {
      if (activeSeats.length < 2) {
        return { ok: false, error: '还需要另一半加入厨房才能双人开黑（或点击单人练习）' };
      }
      if (room.phase === 'lobby' && !activeSeats.every((s) => s.ready)) {
        return { ok: false, error: '请等两位主厨都点击「准备」' };
      }
      room.soloMode = false;
      room.simulation = new KitchenSimulation(
        level,
        [
          { seat: 0, nickname: room.seats[0]!.nickname, appearance: room.seats[0]!.appearance },
          { seat: 1, nickname: room.seats[1]!.nickname, appearance: room.seats[1]!.appearance },
        ],
        { soloMode: false, difficulty: room.difficulty }
      );
    }

    room.phase = 'playing';
    room.pauseRemainingSec = 0;
    room.resumeCountdownSec = 0;
    room.disconnectedName = undefined;
    room.lastActivityMs = nowMs;
    room.snapshotCounter = 0;
    return { ok: true, room };
  }

  handleInput(connId: string, input: PlayerInput): void {
    const found = this.getRoomByConn(connId);
    if (!found) return;
    const { room, seat } = found;
    if (room.phase !== 'playing' || !room.simulation) return;
    const targetPlayer: 0 | 1 = room.soloMode ? 0 : seat;
    room.simulation.setPlayerInput(targetPlayer, input);
    room.lastActivityMs = Date.now();
  }

  handleDisconnect(connId: string, nowMs = Date.now()): ManagedRoom | undefined {
    const found = this.getRoomByConn(connId);
    if (!found) return undefined;
    const { room, seat } = found;
    this.connToRoom.delete(connId);

    const slot = room.seats[seat];
    if (!slot) return undefined;

    if (room.phase === 'lobby' || room.phase === 'finished') {
      room.seats[seat] = null;
      this.rebalanceHostOrDelete(room);
      return this.rooms.has(room.code) ? room : undefined;
    }

    // Active match (playing, resuming, or already paused) -> enter/refresh 30s pause
    slot.connected = false;
    slot.connId = null;
    slot.disconnectedAtMs = nowMs;
    room.phase = 'paused';
    room.pauseRemainingSec = PAUSE_GRACE_SEC;
    room.resumeCountdownSec = 0;
    room.disconnectedName = slot.nickname;
    room.lastActivityMs = nowMs;
    return room;
  }

  leaveRoom(connId: string, nowMs = Date.now()): ManagedRoom | undefined {
    const found = this.getRoomByConn(connId);
    if (!found) return undefined;
    const { room, seat } = found;
    this.connToRoom.delete(connId);
    room.seats[seat] = null;
    room.lastActivityMs = nowMs;

    if (room.phase !== 'lobby') {
      room.phase = 'lobby';
      room.simulation = null;
      room.pauseRemainingSec = 0;
      room.resumeCountdownSec = 0;
      room.disconnectedName = undefined;
      for (const s of room.seats) {
        if (s) s.ready = false;
      }
    }
    this.rebalanceHostOrDelete(room);
    return this.rooms.has(room.code) ? room : undefined;
  }

  endMatchEarly(connId: string): ActionResult {
    const found = this.getRoomByConn(connId);
    if (!found) return { ok: false, error: '未加入房间' };
    const { room } = found;
    this.abortToLobby(room);
    return { ok: true, room };
  }

  returnToLobby(connId: string): ActionResult {
    const found = this.getRoomByConn(connId);
    if (!found) return { ok: false, error: '未加入房间' };
    const { room } = found;
    this.abortToLobby(room);
    return { ok: true, room };
  }

  private abortToLobby(room: ManagedRoom): void {
    room.phase = 'lobby';
    room.simulation = null;
    room.pauseRemainingSec = 0;
    room.resumeCountdownSec = 0;
    room.disconnectedName = undefined;
    for (const i of [0, 1] as const) {
      const s = room.seats[i];
      if (!s) continue;
      if (!s.connected) {
        room.seats[i] = null;
      } else {
        s.ready = false;
      }
    }
    this.rebalanceHostOrDelete(room);
  }

  private rebalanceHostOrDelete(room: ManagedRoom): void {
    const remaining = room.seats.filter((s): s is SeatSlot => s !== null);
    if (remaining.length === 0) {
      this.rooms.delete(room.code);
      return;
    }
    if (!room.seats[room.hostSeat]) {
      room.hostSeat = remaining[0].seat;
    }
  }

  tickAll(dtSec: number, nowMs = Date.now()): RoomTickUpdate[] {
    const updates: RoomTickUpdate[] = [];

    for (const room of [...this.rooms.values()]) {
      if (room.phase === 'paused') {
        const prevWhole = Math.ceil(room.pauseRemainingSec);
        room.pauseRemainingSec = Math.max(0, room.pauseRemainingSec - dtSec);
        const nextWhole = Math.ceil(room.pauseRemainingSec);
        if (room.pauseRemainingSec <= 0) {
          this.abortToLobby(room);
          if (this.rooms.has(room.code)) {
            updates.push({ room, roomStateChanged: true });
          }
        } else if (nextWhole !== prevWhole) {
          updates.push({ room, roomStateChanged: true });
        }
        continue;
      }

      if (room.phase === 'resuming') {
        const prevWhole = Math.ceil(room.resumeCountdownSec);
        room.resumeCountdownSec = Math.max(0, room.resumeCountdownSec - dtSec);
        const nextWhole = Math.ceil(room.resumeCountdownSec);
        if (room.resumeCountdownSec <= 0) {
          room.phase = 'playing';
          room.resumeCountdownSec = 0;
          updates.push({
            room,
            roomStateChanged: true,
            snapshot: room.simulation?.getSnapshot(),
            events: [],
          });
        } else if (nextWhole !== prevWhole) {
          updates.push({ room, roomStateChanged: true });
        }
        continue;
      }

      if (room.phase === 'playing' && room.simulation) {
        const events = room.simulation.step(dtSec);
        room.snapshotCounter++;

        if (room.simulation.isFinished()) {
          room.phase = 'finished';
          for (const s of room.seats) {
            if (s) s.ready = false;
          }
          const summary = room.simulation.getSummary();
          updates.push({
            room,
            roomStateChanged: true,
            snapshot: room.simulation.getSnapshot(),
            events,
            summary,
          });
        } else {
          const snap = room.simulation.getSnapshot();
          const hasEvent = events.length > 0;
          const anyActive =
            snap.chefs.some((c) => Math.abs(c.vx) + Math.abs(c.vy) > 0.05 || c.busyAction !== null) ||
            snap.thrownItems.length > 0;
          // 30Hz instant on game events, 20Hz while actively moving/flying, 15Hz when idle
          const shouldSend =
            hasEvent ||
            (anyActive ? room.snapshotCounter % 3 !== 0 : room.snapshotCounter % 2 === 0);
          if (shouldSend) {
            updates.push({
              room,
              roomStateChanged: false,
              snapshot: snap,
              events,
            });
          }
        }
        continue;
      }

      // Idle room cleanup
      const anyConnected = room.seats.some((s) => s && s.connected);
      if (!anyConnected && nowMs - room.lastActivityMs > IDLE_GC_MS) {
        this.rooms.delete(room.code);
      }
    }

    return updates;
  }
}
