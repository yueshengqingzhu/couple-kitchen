import {
  unpackSnapshotFromWire,
  type ChefAppearance,
  type ClientMessage,
  type GameEvent,
  type GameSnapshot,
  type MatchSummary,
  type RoomState,
  type ServerMessage,
} from '@couple-kitchen/shared';

export function parseRoomCodeFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('room')?.trim().toUpperCase();
  return raw && raw.length > 0 ? raw : null;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpChef(prev: GameSnapshot['chefs'][0], curr: GameSnapshot['chefs'][0], t: number) {
  if ((prev.warpSeq ?? 0) !== (curr.warpSeq ?? 0)) return curr;
  return {
    ...curr,
    x: lerp(prev.x, curr.x, t),
    y: lerp(prev.y, curr.y, t),
  };
}

export function interpolateSnapshots(
  prev: GameSnapshot,
  curr: GameSnapshot,
  alpha: number
): GameSnapshot {
  const t = Math.max(0, Math.min(1, alpha));
  const prevThrown = new Map(prev.thrownItems.map((th) => [th.id, th]));

  return {
    ...curr,
    chefs: [lerpChef(prev.chefs[0], curr.chefs[0], t), lerpChef(prev.chefs[1], curr.chefs[1], t)],
    thrownItems: curr.thrownItems.map((th) => {
      const old = prevThrown.get(th.id);
      if (!old) return th;
      if (Math.hypot(th.x - old.x, th.y - old.y) > 2.5) return th;
      return {
        ...th,
        x: lerp(old.x, th.x, t),
        y: lerp(old.y, th.y, t),
        z: lerp(old.z, th.z, t),
      };
    }),
  };
}

export interface ClientCallbacks {
  onStatus?: (connected: boolean) => void;
  onJoined?: (room: RoomState, seat: 0 | 1) => void;
  onRoomState?: (room: RoomState) => void;
  onSnapshot?: (snapshot: GameSnapshot, events: GameEvent[]) => void;
  onSummary?: (summary: MatchSummary, room: RoomState) => void;
  onError?: (message: string) => void;
}

const SESSION_KEY = 'ck_reconnect_session';

interface SavedSession {
  code: string;
  token: string;
  nickname: string;
  appearance: ChefAppearance;
}

export class GameClient {
  private ws: WebSocket | null = null;
  private callbacks: ClientCallbacks;
  private reconnectTimer: number | null = null;
  private intentionalClose = false;

  private snapBuffer: Array<{ snap: GameSnapshot; recvMs: number }> = [];
  private renderTimeMs: number | null = null;
  private lastQueryMs: number | null = null;

  seat: 0 | 1 = 0;
  room: RoomState | null = null;
  private savedSession: SavedSession | null = null;
  private pendingMessages: ClientMessage[] = [];

  constructor(callbacks: ClientCallbacks) {
    this.callbacks = callbacks;
    this.savedSession = this.loadSession();
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private loadSession(): SavedSession | null {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as SavedSession) : null;
    } catch {
      return null;
    }
  }

  private saveSession(session: SavedSession | null): void {
    this.savedSession = session;
    try {
      if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore storage errors
    }
  }

  private clearSnapshotBuffer(): void {
    this.snapBuffer = [];
    this.renderTimeMs = null;
    this.lastQueryMs = null;
  }

  clearSession(): void {
    this.saveSession(null);
    this.room = null;
    this.clearSnapshotBuffer();
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionalClose = false;
    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.addEventListener('open', () => {
      const urlRoom = parseRoomCodeFromSearch(window.location.search);
      if (urlRoom && this.savedSession && this.savedSession.code !== urlRoom) {
        this.clearSession();
      }
      this.callbacks.onStatus?.(true);
      // Auto-rejoin active room if returning from mobile background/disconnect
      if (this.savedSession) {
        this.send({
          type: 'join_room',
          code: this.savedSession.code,
          nickname: this.savedSession.nickname,
          appearance: this.savedSession.appearance,
          reconnectToken: this.savedSession.token,
        });
      }
      // Flush any user taps made while reconnecting on mobile!
      if (this.pendingMessages.length > 0) {
        const queued = this.pendingMessages.splice(0, this.pendingMessages.length);
        for (const m of queued) {
          this.send(m);
        }
      }
    });

    ws.addEventListener('message', (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      this.handleMessage(msg);
    });

    ws.addEventListener('close', () => {
      this.callbacks.onStatus?.(false);
      this.ws = null;
      if (!this.intentionalClose) {
        this.scheduleReconnect();
      }
    });

    ws.addEventListener('error', () => {
      // close event handles reconnect
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 1200);
  }

  disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  send(msg: ClientMessage): void {
    if (msg.type === 'create_room' || msg.type === 'join_room') {
      // Keep latest profile handy in case of immediate reconnect
      if (this.savedSession) {
        this.savedSession.nickname = msg.nickname;
        this.savedSession.appearance = msg.appearance;
      }
    }
    if (msg.type === 'leave_room') {
      this.clearSession();
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else if (msg.type !== 'input') {
      // Queue non-input button taps and immediately wake WebSocket on mobile!
      this.pendingMessages = this.pendingMessages.filter((m) => m.type !== msg.type);
      this.pendingMessages.push(msg);
      this.connect();
      this.callbacks.onError?.('正在连接服务器，马上为你响应…');
    }
  }

  private handleMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'joined': {
        this.seat = msg.seat;
        this.room = msg.room;
        const me = msg.room.players.find((p) => p.seat === msg.seat);
        if (me) {
          this.saveSession({
            code: msg.room.code,
            token: msg.playerToken,
            nickname: me.nickname,
            appearance: me.appearance,
          });
        }
        this.callbacks.onJoined?.(msg.room, msg.seat);
        break;
      }
      case 'room_state': {
        this.room = msg.room;
        if (msg.room.phase === 'lobby') {
          this.clearSnapshotBuffer();
        }
        this.callbacks.onRoomState?.(msg.room);
        break;
      }
      case 'snapshot': {
        const now = performance.now();
        const unpacked = unpackSnapshotFromWire(msg.snapshot);
        const prev = this.snapBuffer[this.snapBuffer.length - 1];
        // Reset buffer cleanly on level switch or rematch tick reset
        if (prev && (prev.snap.levelId !== unpacked.levelId || unpacked.tick < prev.snap.tick)) {
          this.clearSnapshotBuffer();
        }
        this.snapBuffer.push({ snap: unpacked, recvMs: now });
        if (this.snapBuffer.length > 12) {
          this.snapBuffer.shift();
        }
        this.callbacks.onSnapshot?.(unpacked, msg.events);
        break;
      }
      case 'match_summary': {
        this.room = msg.room;
        this.callbacks.onSummary?.(msg.summary, msg.room);
        break;
      }
      case 'error': {
        if (
          this.savedSession &&
          (msg.message.includes('找不到这个房间号') ||
            msg.message.includes('房间已满') ||
            msg.message.includes('正在营业中'))
        ) {
          this.clearSession();
        }
        this.callbacks.onError?.(msg.message);
        break;
      }
    }
  }

  getLatestSnapshot(): GameSnapshot | null {
    if (this.snapBuffer.length === 0) return null;
    return this.snapBuffer[this.snapBuffer.length - 1].snap;
  }

  getInterpolatedSnapshot(nowMs: number): GameSnapshot | null {
    const count = this.snapBuffer.length;
    if (count === 0) return null;
    const latest = this.snapBuffer[count - 1];
    if (count === 1) return latest.snap;

    const INTERP_DELAY_MS = 65;
    const targetRenderTime = latest.recvMs - INTERP_DELAY_MS;
    if (this.renderTimeMs === null || this.lastQueryMs === null) {
      this.renderTimeMs = targetRenderTime;
      this.lastQueryMs = nowMs;
    } else {
      const dtMs = Math.max(0, Math.min(50, nowMs - this.lastQueryMs));
      this.lastQueryMs = nowMs;
      this.renderTimeMs += dtMs;
      const err = targetRenderTime - this.renderTimeMs;
      if (Math.abs(err) > 260) {
        this.renderTimeMs = targetRenderTime;
      } else {
        // Gentle clock-drift alignment so 5G TCP bursts never cause sudden jumps or stalls
        this.renderTimeMs += err * Math.min(1, dtMs * 0.008);
      }
    }

    if (this.renderTimeMs <= this.snapBuffer[0].recvMs) {
      return this.snapBuffer[0].snap;
    }
    if (this.renderTimeMs >= latest.recvMs) {
      return latest.snap;
    }

    for (let i = count - 2; i >= 0; i--) {
      const a = this.snapBuffer[i];
      const b = this.snapBuffer[i + 1];
      if (this.renderTimeMs >= a.recvMs && this.renderTimeMs <= b.recvMs) {
        const span = Math.max(1, b.recvMs - a.recvMs);
        const alpha = (this.renderTimeMs - a.recvMs) / span;
        return interpolateSnapshots(a.snap, b.snap, alpha);
      }
    }
    return latest.snap;
  }
}
