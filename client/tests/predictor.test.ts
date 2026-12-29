import { describe, it, expect } from 'vitest';
import { FIXED_TICK_DT, getLevelById, KitchenSimulation, type GameSnapshot, type PlayerInput } from '@couple-kitchen/shared';
import { LocalChefPredictor } from '../src/predictor';

const PLAYERS = [
  { seat: 0 as const, nickname: 'A', appearance: { color: '#ff7b7b' as const, hat: 'chef_hat' as const } },
  { seat: 1 as const, nickname: 'B', appearance: { color: '#6ec6ff' as const, hat: 'shiba' as const } },
] as const;

function makeMoveInput(moveX: number, moveY: number, dashThrowPressed = false): PlayerInput {
  return {
    moveX,
    moveY,
    interactPressed: false,
    dashThrowPressed,
    switchChefPressed: false,
    emoteId: null,
  };
}

/**
 * Simulates a real client-server loop with configurable uplink/downlink latency
 * and optional 5G TCP packet burst jitter.
 */
function runNetworkedSimulation(opts: {
  levelId: number;
  startPos?: { x: number; y: number };
  totalFrames60Hz: number;
  oneWayDelayMs: number;
  burstEveryNTicks?: number;
  inputAtFrame: (frameIdx: number) => PlayerInput;
}) {
  const sim = new KitchenSimulation(getLevelById(opts.levelId)!, [PLAYERS[0], PLAYERS[1]], {
    rngSeed: 42,
    soloMode: true,
  });
  if (opts.startPos) {
    sim.debugSetChefPosition(0, opts.startPos.x, opts.startPos.y, 1, 0);
  }
  const predictor = new LocalChefPredictor();

  const inFlightToServer: Array<{ deliverAtMs: number; cmd: PlayerInput }> = [];
  const inFlightToClient: Array<{ deliverAtMs: number; snap: GameSnapshot }> = [];

  let latestClientSnap = sim.getSnapshot();
  let serverAccumMs = 0;
  let nowMs = 0;
  let serverTicks = 0;

  const renderedX: number[] = [];
  const renderedY: number[] = [];
  let maxSingleFrameJump = 0;
  let backwardsStepsWhileMovingRight = 0;

  const frameDt = 1 / 60;
  const frameMs = frameDt * 1000;
  let pendingDash = false;

  for (let f = 0; f < opts.totalFrames60Hz; f++) {
    nowMs += frameMs;
    const desired = opts.inputAtFrame(f);
    if (desired.dashThrowPressed) pendingDash = true;

    // Deliver any server snapshots whose simulated network arrival time has elapsed
    while (inFlightToClient.length > 0 && inFlightToClient[0].deliverAtMs <= nowMs) {
      latestClientSnap = inFlightToClient.shift()!.snap;
    }

    const out = predictor.stepFrame(
      latestClientSnap,
      latestClientSnap,
      0,
      frameDt,
      () => {
        const d = pendingDash;
        pendingDash = false;
        return makeMoveInput(desired.moveX, desired.moveY, d);
      },
      (cmd) => {
        // Optional 5G TCP jitter: delay packets into bursts
        const jitter =
          opts.burstEveryNTicks && cmd.seq && cmd.seq % opts.burstEveryNTicks !== 0
            ? (opts.burstEveryNTicks - (cmd.seq % opts.burstEveryNTicks)) * 28
            : 0;
        inFlightToServer.push({
          deliverAtMs: nowMs + opts.oneWayDelayMs + jitter,
          cmd,
        });
        inFlightToServer.sort((a, b) => a.deliverAtMs - b.deliverAtMs);
      }
    );

    const cx = out.chefs[0].x;
    const cy = out.chefs[0].y;
    if (renderedX.length > 0) {
      const prevX = renderedX[renderedX.length - 1];
      const prevY = renderedY[renderedY.length - 1];
      const jump = Math.hypot(cx - prevX, cy - prevY);
      if (jump > maxSingleFrameJump) maxSingleFrameJump = jump;
      if (desired.moveX > 0.5 && cx < prevX - 0.005) {
        backwardsStepsWhileMovingRight++;
      }
    }
    renderedX.push(cx);
    renderedY.push(cy);

    // Advance authoritative server at 30Hz
    serverAccumMs += frameMs;
    while (serverAccumMs >= FIXED_TICK_DT * 1000 - 1e-6) {
      serverAccumMs -= FIXED_TICK_DT * 1000;
      while (inFlightToServer.length > 0 && inFlightToServer[0].deliverAtMs <= nowMs) {
        sim.setPlayerInput(0, inFlightToServer.shift()!.cmd);
      }
      sim.step(FIXED_TICK_DT);
      serverTicks++;
      inFlightToClient.push({
        deliverAtMs: nowMs + opts.oneWayDelayMs,
        snap: sim.getSnapshot(),
      });
    }
  }

  // Drain remaining network packets so server & client settle
  const settleFrames = Math.ceil((opts.oneWayDelayMs * 2 + 400) / frameMs);
  for (let s = 0; s < settleFrames; s++) {
    nowMs += frameMs;
    while (inFlightToClient.length > 0 && inFlightToClient[0].deliverAtMs <= nowMs) {
      latestClientSnap = inFlightToClient.shift()!.snap;
    }
    const out = predictor.stepFrame(
      latestClientSnap,
      latestClientSnap,
      0,
      frameDt,
      () => makeMoveInput(0, 0, false),
      (cmd) => {
        inFlightToServer.push({ deliverAtMs: nowMs + opts.oneWayDelayMs, cmd });
      }
    );
    const prevX = renderedX[renderedX.length - 1];
    const prevY = renderedY[renderedY.length - 1];
    const jump = Math.hypot(out.chefs[0].x - prevX, out.chefs[0].y - prevY);
    if (jump > maxSingleFrameJump) maxSingleFrameJump = jump;
    renderedX.push(out.chefs[0].x);
    renderedY.push(out.chefs[0].y);

    serverAccumMs += frameMs;
    while (serverAccumMs >= FIXED_TICK_DT * 1000 - 1e-6) {
      serverAccumMs -= FIXED_TICK_DT * 1000;
      while (inFlightToServer.length > 0 && inFlightToServer[0].deliverAtMs <= nowMs) {
        sim.setPlayerInput(0, inFlightToServer.shift()!.cmd);
      }
      sim.step(FIXED_TICK_DT);
      inFlightToClient.push({
        deliverAtMs: nowMs + opts.oneWayDelayMs,
        snap: sim.getSnapshot(),
      });
    }
  }

  const finalServer = sim.getSnapshot().chefs[0];
  const finalClientX = renderedX[renderedX.length - 1];
  const finalClientY = renderedY[renderedY.length - 1];

  return {
    serverTicks,
    maxSingleFrameJump,
    backwardsStepsWhileMovingRight,
    finalServer,
    finalClientX,
    finalClientY,
    renderedX,
    renderedY,
  };
}

describe('LocalChefPredictor (zero-teleport seq-replayed prediction)', () => {
  it('moves locally controlled chef immediately before next server snapshot arrives', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const snap = sim.getSnapshot();
    const startX = snap.chefs[0].x;
    const predictor = new LocalChefPredictor();
    const sent: PlayerInput[] = [];

    let out = snap;
    for (let i = 0; i < 6; i++) {
      out = predictor.stepFrame(
        snap,
        snap,
        0,
        1 / 60,
        () => makeMoveInput(1, 0),
        (cmd) => sent.push(cmd)
      );
    }
    expect(sent.length).toBeGreaterThanOrEqual(2);
    expect(sent[0].seq).toBe(1);
    expect(out.chefs[0].x).toBeGreaterThan(startX + 0.2);
    expect(out.chefs[0].facingX).toBe(1);
  });

  it('never teleports or snaps backwards during sustained 450ms RTT walking', () => {
    const res = runNetworkedSimulation({
      levelId: 1,
      startPos: { x: 2.5, y: 3.5 },
      totalFrames60Hz: 110, // ~1.83s continuous movement
      oneWayDelayMs: 225, // 450ms RTT!
      inputAtFrame: (f) => (f < 85 ? makeMoveInput(1, 0) : makeMoveInput(0, 0)),
    });

    // Zero backwards rubber-band steps while walking right!
    expect(res.backwardsStepsWhileMovingRight).toBe(0);
    // Max per-frame movement stays tiny (normal 60fps step is 3.6/60 = 0.06 tiles; never teleports!)
    expect(res.maxSingleFrameJump).toBeLessThan(0.15);
    // Final settled position matches authoritative server within 0.01 tiles!
    expect(Math.hypot(res.finalClientX - res.finalServer.x, res.finalClientY - res.finalServer.y)).toBeLessThan(0.01);
  });

  it('survives 450ms RTT + severe 5G TCP packet bursts with zero teleporting', () => {
    const res = runNetworkedSimulation({
      levelId: 1,
      startPos: { x: 2.5, y: 3.5 },
      totalFrames60Hz: 120,
      oneWayDelayMs: 225, // 450ms base RTT + burst jitter up to +112ms
      burstEveryNTicks: 4,
      inputAtFrame: (f) => (f < 75 ? makeMoveInput(1, 0) : makeMoveInput(0, 0)),
    });

    expect(res.backwardsStepsWhileMovingRight).toBe(0);
    expect(res.maxSingleFrameJump).toBeLessThan(0.18);
    expect(Math.hypot(res.finalClientX - res.finalServer.x, res.finalClientY - res.finalServer.y)).toBeLessThan(0.02);
  });

  it('predicts Dash immediately at 400ms RTT with zero rubber-band snap', () => {
    const res = runNetworkedSimulation({
      levelId: 1,
      startPos: { x: 2.5, y: 3.5 },
      totalFrames60Hz: 90,
      oneWayDelayMs: 200, // 400ms RTT
      inputAtFrame: (f) => makeMoveInput(1, 0, f === 10),
    });

    expect(res.backwardsStepsWhileMovingRight).toBe(0);
    // During dash at 8.5 tiles/s, 60fps step is 8.5/60 = 0.142 tiles; must NEVER jump > 0.25!
    expect(res.maxSingleFrameJump).toBeLessThan(0.25);
    expect(Math.hypot(res.finalClientX - res.finalServer.x, res.finalClientY - res.finalServer.y)).toBeLessThan(0.02);
  });

  it('snaps cleanly ONLY when server increments warpSeq (portal teleport / bridge splash)', () => {
    const sim = new KitchenSimulation(getLevelById(7)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const predictor = new LocalChefPredictor();
    const snap1 = sim.getSnapshot();
    predictor.stepFrame(snap1, snap1, 0, 1 / 60, () => makeMoveInput(0, 0), () => {});

    // Server teleports chef to opposite lab (increments warpSeq)
    sim.debugSetChefPosition(0, 8.5, 5.5, 1, 0);
    const snap2 = sim.getSnapshot();
    expect(snap2.chefs[0].warpSeq).toBeGreaterThan(snap1.chefs[0].warpSeq ?? 0);

    const out = predictor.stepFrame(snap2, snap2, 0, 1 / 60, () => makeMoveInput(0, 0), () => {});
    expect(out.chefs[0].x).toBeCloseTo(8.5, 2);
    expect(out.chefs[0].y).toBeCloseTo(5.5, 2);
  });

  it('smoothly absorbs unexpected server corrections (like partner bump) without single-frame teleport', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const predictor = new LocalChefPredictor();
    const snap1 = sim.getSnapshot();
    let out = predictor.stepFrame(snap1, snap1, 0, 1 / 60, () => makeMoveInput(0, 0), () => {});
    const beforeX = out.chefs[0].x;

    // Simulate a sudden 0.6-tile authoritative push (e.g. partner dash knockback) WITHOUT warpSeq change
    const bumpedSnap: GameSnapshot = {
      ...snap1,
      tick: snap1.tick + 1,
      chefs: [
        { ...snap1.chefs[0], x: beforeX + 0.6 },
        snap1.chefs[1],
      ],
    };

    out = predictor.stepFrame(bumpedSnap, bumpedSnap, 0, 1 / 60, () => makeMoveInput(0, 0), () => {});
    // First frame should NOT jump the full 0.6 tiles at once!
    expect(Math.abs(out.chefs[0].x - beforeX)).toBeLessThan(0.16);

    // After ~0.4s of rendering, smoothly settles onto the authoritative bumped position
    for (let i = 0; i < 30; i++) {
      out = predictor.stepFrame(bumpedSnap, bumpedSnap, 0, 1 / 60, () => makeMoveInput(0, 0), () => {});
    }
    expect(out.chefs[0].x).toBeCloseTo(beforeX + 0.6, 2);
  });
});
