import './styles.css';
import { getLevelById } from '@couple-kitchen/shared';
import { GameClient, parseRoomCodeFromSearch } from './net.js';
import { InputController } from './input.js';
import { SoundEngine, type BgmStyle } from './audio.js';
import { KitchenRenderer } from './renderer.js';
import { LocalChefPredictor } from './predictor.js';
import { WorldMap3D } from './scene/worldMap3D.js';
import { UIController } from './ui.js';

function bgmStyleForLevel(levelId: number): BgmStyle {
  const theme = getLevelById(levelId)?.theme;
  if (theme === 'sushi' || theme === 'hotpot' || theme === 'nightmarket' || theme === 'tea_house') {
    return 'asian';
  }
  if (theme === 'highway' || theme === 'portal' || theme === 'ice' || theme === 'volcano') {
    return 'action';
  }
  return 'bistro';
}

const sound = new SoundEngine();
const input = new InputController();
const predictor = new LocalChefPredictor();
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const renderer = new KitchenRenderer(canvas);
const worldMapCanvas = document.getElementById('world-map-canvas') as HTMLCanvasElement;

let localReady = false;
let lastHudRenderMs = 0;
let lastFrameMs = 0;
let lastPhase: string = 'home';
let lastFinalTickSec = -1;
let lastChopTickMs = 0;
let lastBurnWarnMs = 0;

const worldMap = new WorldMap3D(worldMapCanvas, (levelId) => {
  if (!client.room) return;
  if (client.seat === client.room.hostSeat) {
    sound.unlock();
    sound.play('pickup');
    client.send({ type: 'select_level', levelId });
  } else {
    ui.showToast('由房主驾驶餐车切换关卡哦');
  }
});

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
    worldMap.setActive(room.phase === 'lobby');
    if (room.phase === 'lobby') {
      predictor.reset();
      worldMap.syncSelection(room.levelId, ui.getStarsMap());
    } else {
      renderer.resize();
    }
    lastPhase = room.phase;
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', '/');
    }
  },
  onRoomState(room) {
    const prevPhase = lastPhase;
    lastPhase = room.phase;
    localReady = room.players.find((p) => p.seat === client.seat)?.ready ?? false;
    ui.renderRoom(room, client.seat);
    worldMap.setActive(room.phase === 'lobby');
    if (room.phase === 'lobby') {
      predictor.reset();
      worldMap.syncSelection(room.levelId, ui.getStarsMap());
    } else {
      renderer.resize();
    }
    if (room.phase === 'playing') {
      sound.startBgm(bgmStyleForLevel(room.levelId));
      if (prevPhase === 'lobby' || prevPhase === 'finished') {
        predictor.reset();
        lastFinalTickSec = -1;
        ui.playRoundStartCeremony((k) => sound.play(k));
      }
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
        if (ev.type === 'deliver_success' || ev.type === 'heart_boost') sound.vibrate([20, 30, 35]);
        else if (ev.type === 'burn_fire' || ev.type === 'bump' || ev.type === 'bridge_drop') sound.vibrate([35, 25, 35]);
        else if (ev.type === 'portal_warp' || ev.type === 'dash' || ev.type === 'throw') sound.vibrate(18);
        else if (ev.type === 'pickup' || ev.type === 'chop_done') sound.vibrate(10);
      }
    }
    sound.setUrgentTempo(snapshot.timeRemaining <= 30);

    const now = performance.now();
    // Rhythmic chopping-board sound while any chef is actively chopping!
    const anyChopping = snapshot.chefs.some((c) => c.busyAction === 'chop');
    if (anyChopping && now - lastChopTickMs > 340) {
      lastChopTickMs = now;
      sound.play('chop_tick');
    }
    // Overcooked pre-fire urgent beep when cooked cookware is nearing burn!
    const anyNearBurn = snapshot.tiles.some(
      (t) =>
        (t.type === 'stove' || t.type === 'oven') &&
        t.item?.kind === 'cookware' &&
        t.item.state === 'cooked' &&
        t.item.burnTimer > 2.2
    );
    if (anyNearBurn && now - lastBurnWarnMs > 720) {
      lastBurnWarnMs = now;
      sound.play('burn_warn');
    }

    // Final 10-second urgent countdown ticks!
    const secCeil = Math.ceil(snapshot.timeRemaining);
    if (secCeil <= 10 && secCeil >= 1 && secCeil !== lastFinalTickSec) {
      lastFinalTickSec = secCeil;
      sound.play('final_tick');
    }

    if (now - lastHudRenderMs > 80) {
      lastHudRenderMs = now;
      ui.renderHud(snapshot, client.seat);
    }
  },
  onSummary(summary, room) {
    lastPhase = room.phase;
    sound.stopBgm();
    sound.play('match_end');
    ui.showTimesUpBanner();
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
    onSelectDifficulty(difficulty) {
      sound.unlock();
      sound.play('pickup');
      client.send({ type: 'select_difficulty', difficulty });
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
      worldMap.setActive(false);
      lastPhase = 'home';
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
    onNextLevel(nextLevelId) {
      sound.unlock();
      sound.play('pickup');
      const solo = client.room?.soloMode ?? false;
      client.send({ type: 'select_level', levelId: nextLevelId });
      client.send({ type: 'start_match', soloPractice: solo });
    },
    onToggleMute() {
      const next = !sound.isMuted();
      sound.setMuted(next);
      return next;
    },
    onToggleFastMode() {
      const next = !renderer.isFastMode();
      renderer.setFastMode(next);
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
  sound.isMuted(),
  renderer.isFastMode()
);

const joystickZone = document.getElementById('joystick-zone')!;
input.attachTouchZone(joystickZone);
input.attachKeyboard();

// Immediately send non-movement action taps (Interact / Emote / Throw) with 0ms wait
// without creating duplicate movement seq ticks! Dash & Solo Switch stay tick-synced with seq.
input.setInstantActionHandler((kind) => {
  if (client.room?.phase !== 'playing') return;
  if (kind === 'switch') return;
  const latest = client.getLatestSnapshot();
  const activeSeat = latest ? (latest.soloMode ? latest.activeSoloChef : client.seat) : client.seat;
  const holding = latest?.chefs[activeSeat]?.holding;
  const isThrow = Boolean(holding && holding.kind === 'ingredient' && (holding.state === 'raw' || holding.state === 'chopped'));
  if (kind === 'dash_throw' && !isThrow) {
    // Dash rides cleanly on the next 30Hz seq command (<= 16ms avg) for 100% deterministic prediction!
    return;
  }
  const instant = input.pollInstantActionsOnly(kind === 'dash_throw' && isThrow);
  client.send({ type: 'input', input: instant });
});

window.addEventListener('resize', () => {
  renderer.resize();
  worldMap.resize();
});
window.addEventListener('orientationchange', () =>
  setTimeout(() => {
    renderer.resize();
    worldMap.resize();
  }, 150)
);

function frame(nowMs: number): void {
  const dt = lastFrameMs ? Math.min(0.05, (nowMs - lastFrameMs) / 1000) : 1 / 60;
  lastFrameMs = nowMs;

  if (client.room && client.room.phase === 'lobby') {
    worldMap.render(nowMs);
  } else if (client.room && client.room.phase !== 'lobby') {
    const rawSnap = client.getInterpolatedSnapshot(nowMs);
    const latestSnap = client.getLatestSnapshot();
    if (rawSnap && latestSnap) {
      const snap =
        client.room.phase === 'playing'
          ? predictor.stepFrame(
              rawSnap,
              latestSnap,
              client.seat,
              dt,
              () => input.pollInput(),
              (cmd) => client.send({ type: 'input', input: cmd })
            )
          : rawSnap;
      renderer.render(snap, client.seat, input.getJoystickVisual(), nowMs);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

client.connect();
