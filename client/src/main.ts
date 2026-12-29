import './styles.css';
import { GameClient, parseRoomCodeFromSearch } from './net.js';
import { InputController } from './input.js';
import { SoundEngine } from './audio.js';
import { KitchenRenderer } from './renderer.js';
import { UIController } from './ui.js';

const sound = new SoundEngine();
const input = new InputController();
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const renderer = new KitchenRenderer(canvas);

let localReady = false;
let lastHudRenderMs = 0;

const client = new GameClient({
  onStatus(connected) {
    ui.setConnected(connected);
    if (connected) {
      const urlRoom = parseRoomCodeFromSearch(window.location.search);
      if (urlRoom && !client.room) {
        ui.setRoomCodeInput(urlRoom);
        client.send({
          type: 'join_room',
          code: urlRoom,
          ...ui.getProfile(),
        });
      }
    }
  },
  onJoined(room, seat) {
    localReady = room.players.find((p) => p.seat === seat)?.ready ?? false;
    ui.renderRoom(room, seat);
    if (room.phase !== 'lobby') renderer.resize();
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', '/');
    }
  },
  onRoomState(room) {
    localReady = room.players.find((p) => p.seat === client.seat)?.ready ?? false;
    ui.renderRoom(room, client.seat);
    if (room.phase !== 'lobby') {
      renderer.resize();
    }
    if (room.phase === 'playing') {
      sound.startBgm();
    } else {
      sound.stopBgm();
    }
    if (room.phase === 'resuming') {
      sound.play('countdown');
    }
  },
  onSnapshot(snapshot, events) {
    if (events.length > 0) {
      renderer.ingestEvents(events);
      for (const ev of events) {
        sound.play(ev.type);
      }
    }
    sound.setUrgentTempo(snapshot.timeRemaining <= 30);

    const now = performance.now();
    if (now - lastHudRenderMs > 80) {
      lastHudRenderMs = now;
      ui.renderHud(snapshot, client.seat);
    }
  },
  onSummary(summary, room) {
    sound.stopBgm();
    sound.play('match_end');
    ui.renderRoom(room, client.seat);
    ui.showResults(summary);
  },
  onError(message) {
    ui.showToast(message);
  },
});

const ui = new UIController(
  {
    onCreateRoom(profile) {
      sound.unlock();
      client.send({ type: 'create_room', ...profile });
    },
    onJoinRoom(code, profile) {
      sound.unlock();
      client.send({ type: 'join_room', code, ...profile });
    },
    onSelectLevel(levelId) {
      client.send({ type: 'select_level', levelId });
    },
    onToggleReady() {
      sound.unlock();
      localReady = !localReady;
      client.send({ type: 'set_ready', ready: localReady });
    },
    onStartMatch(soloPractice) {
      sound.unlock();
      client.send({ type: 'start_match', soloPractice });
    },
    onLeaveRoom() {
      sound.stopBgm();
      client.send({ type: 'leave_room' });
    },
    onEndEarly() {
      sound.stopBgm();
      client.send({ type: 'end_match_early' });
    },
    onReturnToLobby() {
      sound.stopBgm();
      client.send({ type: 'return_to_lobby' });
    },
    onRematch() {
      sound.unlock();
      const solo = client.room?.soloMode ?? false;
      client.send({ type: 'start_match', soloPractice: solo });
    },
    onToggleMute() {
      const next = !sound.isMuted();
      sound.setMuted(next);
      return next;
    },
    onEmote(id) {
      sound.unlock();
      input.triggerEmote(id);
    },
    onInteractTouch() {
      sound.unlock();
      input.triggerInteract();
    },
    onDashThrowTouch() {
      sound.unlock();
      input.triggerDashThrow();
    },
    onSwitchChefTouch() {
      sound.unlock();
      input.triggerSwitchChef();
    },
  },
  sound.isMuted()
);

const joystickZone = document.getElementById('joystick-zone')!;
input.attachTouchZone(joystickZone);
input.attachKeyboard();

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('orientationchange', () => setTimeout(() => renderer.resize(), 150));

window.setInterval(() => {
  if (client.room?.phase === 'playing') {
    const polled = input.pollInput();
    client.send({ type: 'input', input: polled });
  }
}, 33);

function frame(nowMs: number): void {
  if (client.room && client.room.phase !== 'lobby') {
    const snap = client.getInterpolatedSnapshot(nowMs);
    if (snap) {
      renderer.render(snap, client.seat, input.getJoystickVisual(), nowMs);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

client.connect();
