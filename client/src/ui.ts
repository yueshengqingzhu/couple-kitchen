import {
  DISH_RECIPES,
  EMOTE_DEFS,
  INGREDIENT_META,
  LEVELS,
  getLevelById,
  type ApronColor,
  type ChefAppearance,
  type DifficultyMode,
  type EmoteId,
  type GameSnapshot,
  type HatStyle,
  type MatchSummary,
  type RoomState,
} from '@couple-kitchen/shared';
import { COMP_BADGES, DISH_SVGS } from './foodIcons.js';

const PROFILE_KEY = 'ck_player_profile';
const STARS_KEY = 'ck_level_stars';
const SCORES_KEY = 'ck_level_scores';

const DIFFICULTIES: Array<{ id: DifficultyMode; label: string; tip: string }> = [
  { id: 'sweet', label: '🥰 甜蜜', tip: '210秒 · 更慢糊锅 · 耐心更长' },
  { id: 'normal', label: '🔥 经典', tip: '180秒 · 原汁原味胡闹厨房' },
  { id: 'chaos', label: '💀 地狱', tip: '150秒 · 极速糊锅 · 1.25x高分' },
];

const COLORS: ApronColor[] = ['#ff7b7b', '#6ec6ff', '#ffd166', '#95d5b2', '#c792ea', '#ff9f68'];

const HATS: Array<{ id: HatStyle; icon: string; label: string }> = [
  { id: 'chef_hat', icon: '👨‍🍳', label: '厨师' },
  { id: 'cat_ears', icon: '🐱', label: '橘猫' },
  { id: 'bear_ears', icon: '🐼', label: '熊猫' },
  { id: 'shiba', icon: '🐕', label: '柴犬' },
  { id: 'penguin', icon: '🐧', label: '企鹅' },
  { id: 'bow', icon: '🎀', label: '蝴蝶结' },
];

const DISH_STEPS_HINT: Record<string, string> = {
  classic_burger: '🍔 经典汉堡：切肉饼 → 煎锅煎熟 + 面包 → 装盘出餐！',
  garden_burger: '🍔 田园汉堡：煎肉饼 + 切生菜 + 切番茄 + 面包 → 装盘出餐！',
  tomato_egg_rice: '🍛 番茄炒蛋饭：煮锅煮米饭 + 煎锅炒(切番茄+鸡蛋) → 装盘！',
  tomato_egg_soup: '🍲 番茄蛋花汤：切番茄 + 鸡蛋 → 放入汤锅煮熟 → 装盘！',
  salmon_sushi: '🍣 三文鱼寿司：煮米饭 + 切三文鱼 + 海苔 → 装盘！',
  cucumber_roll: '🥒 黄瓜卷：煮米饭 + 切黄瓜 + 海苔 → 装盘！',
  combo_sushi: '🍱 双拼寿司：煮米饭 + 切三文鱼 + 切黄瓜 + 海苔 → 装盘！',
  tomato_beef_hotpot: '🥘 番茄肥牛锅：切番茄 + 肥牛 → 汤锅煮沸 → 装盘！',
  mushroom_shrimp_hotpot: '🥘 菌菇虾滑锅：切香菇 + 虾滑 → 汤锅煮沸 → 装盘！',
  deluxe_hotpot: '🍲 豪华全家福锅：切番茄 + 肥牛 + 虾滑 → 汤锅煮沸 → 装盘！',
  margherita_pizza: '🍕 玛格丽特披萨：面团 + 切番茄 + 切芝士 → 放烤盘进烤炉 → 装盘！',
  beef_pizza: '🍕 肥牛芝士披萨：面团 + 切芝士 + 肥牛 → 放烤盘进烤炉 → 装盘！',
  xiaolongbao: '🥟 鲜肉小笼包：面团 + 切肉饼 → 放入竹蒸笼蒸熟 → 装盘！',
  shrimp_dumpling: '🥟 翡翠虾饺：面团 + 虾滑 → 放入竹蒸笼蒸熟 → 装盘！',
};

function interactHintIcon(hint: string): string {
  if (hint.includes('切菜')) return '🔪';
  if (hint.includes('洗')) return '🫧';
  if (hint.includes('灭火')) return '🧯';
  if (hint.includes('出餐')) return '🛎️';
  if (hint.includes('装盘')) return '🍽️';
  if (hint.includes('烤')) return '🍕';
  if (hint.includes('蒸')) return '🥟';
  if (hint.includes('下锅') || hint.includes('锅')) return '🍳';
  if (hint.includes('交换')) return '🔄';
  if (hint.includes('倒掉')) return '🗑️';
  if (hint.includes('放')) return '📥';
  return '✋';
}

export interface PlayerProfile {
  nickname: string;
  appearance: ChefAppearance;
}

export interface UIHandlers {
  onCreateRoom: (profile: PlayerProfile) => void;
  onJoinRoom: (code: string, profile: PlayerProfile) => void;
  onSelectLevel: (levelId: number) => void;
  onSelectDifficulty: (difficulty: DifficultyMode) => void;
  onToggleReady: () => void;
  onStartMatch: (soloPractice: boolean) => void;
  onLeaveRoom: () => void;
  onEndEarly: () => void;
  onReturnToLobby: () => void;
  onRematch: () => void;
  onNextLevel: (nextLevelId: number) => void;
  onToggleMute: () => boolean;
  onToggleFastMode: () => boolean;
  onEmote: (id: EmoteId) => void;
  onInteractTouch: () => void;
  onDashThrowTouch: () => void;
  onSwitchChefTouch: () => void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing DOM element #${id}`);
  return node as T;
}

function bindInstantTouch(button: HTMLElement, fn: () => void): void {
  let suppressClickUntil = 0;
  button.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      suppressClickUntil = Date.now() + 400;
      button.classList.add('pressed');
      fn();
    },
    { passive: false }
  );
  const release = () => button.classList.remove('pressed');
  button.addEventListener('touchend', release, { passive: true });
  button.addEventListener('touchcancel', release, { passive: true });
  button.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) {
      e.preventDefault();
      return;
    }
    fn();
  });
}

function safeColor(color: string): string {
  return COLORS.includes(color as ApronColor) ? color : '#ff7b7b';
}

export class UIController {
  private handlers: UIHandlers;
  private profile: PlayerProfile;
  private toastTimer: number | null = null;
  private lastRoom: RoomState | null = null;
  private localSeat: 0 | 1 = 0;

  private screenHome = el<HTMLElement>('screen-home');
  private screenLobby = el<HTMLElement>('screen-lobby');
  private screenGame = el<HTMLElement>('screen-game');
  private connBadge = el<HTMLElement>('conn-badge');
  private toastEl = el<HTMLElement>('toast');
  private roomCodeInput = el<HTMLInputElement>('room-code-input');
  private nicknameInput = el<HTMLInputElement>('nickname-input');
  private hudOrders = el<HTMLElement>('hud-orders');
  private hudTimer = el<HTMLElement>('hud-timer');
  private hudTimerText = el<HTMLElement>('hud-timer-text');
  private hudScore = el<HTMLElement>('hud-score');
  private hudCombo = el<HTMLElement>('hud-combo');
  private hudStarFill = el<HTMLElement>('hud-star-fill');
  private hudStarIcons = el<HTMLElement>('hud-star-icons');
  private hudNextStar = el<HTMLElement>('hud-next-star');
  private btnMute = el<HTMLButtonElement>('btn-mute');
  private btnPerfMode = el<HTMLButtonElement>('btn-perf-mode');
  private btnToggleOrders = el<HTMLButtonElement>('btn-toggle-orders');
  private btnSwitchChef = el<HTMLButtonElement>('btn-switch-chef');
  private btnInteract = el<HTMLButtonElement>('btn-interact');
  private btnDashThrow = el<HTMLButtonElement>('btn-dash-throw');
  private btnNextLevel = el<HTMLButtonElement>('btn-next-level');
  private dashIcon = el<HTMLElement>('dash-icon');
  private dashLabel = el<HTMLElement>('dash-label');
  private interactIcon = el<HTMLElement>('interact-icon');
  private interactLabel = el<HTMLElement>('interact-label');
  private lastShownScore = 0;
  private scorePopTimer: number | null = null;
  private ordersMini = false;
  private lastSummaryLevelId = 1;
  private pauseOverlay = el<HTMLElement>('pause-overlay');
  private pauseTitle = el<HTMLElement>('pause-title');
  private pauseDesc = el<HTMLElement>('pause-desc');
  private pauseCountdown = el<HTMLElement>('pause-countdown');
  private btnEndEarly = el<HTMLButtonElement>('btn-end-early');
  private resultsOverlay = el<HTMLElement>('results-overlay');
  private roundBanner = el<HTMLElement>('round-banner');
  private finalTenVignette = el<HTMLElement>('final-ten-vignette');
  private heartBoostPill = el<HTMLElement>('heart-boost-pill');
  private lowPlatePill = el<HTMLElement>('low-plate-pill');
  private recipeAtlasCard = el<HTMLElement>('recipe-atlas-card');
  private recipeAtlasTitle = el<HTMLElement>('recipe-atlas-title');
  private recipeAtlasList = el<HTMLElement>('recipe-atlas-list');
  private currentAtlasLevelId = -1;
  private bannerTimers: number[] = [];

  constructor(handlers: UIHandlers, initialMuted: boolean, initialFastMode = false) {
    this.handlers = handlers;
    this.profile = this.loadProfile();
    this.btnMute.textContent = initialMuted ? '🔇' : '🔊';
    this.btnPerfMode.textContent = initialFastMode ? '⚡' : '✨';
    this.setupHome();
    this.setupLobby();
    this.setupGameControls();
  }

  getProfile(): PlayerProfile {
    this.profile.nickname = this.nicknameInput.value.trim() || '主厨一号';
    this.saveProfile();
    return {
      nickname: this.profile.nickname,
      appearance: { ...this.profile.appearance },
    };
  }

  setRoomCodeInput(code: string): void {
    this.roomCodeInput.value = code.toUpperCase();
  }

  private loadProfile(): PlayerProfile {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PlayerProfile;
        if (parsed.nickname && parsed.appearance?.color && parsed.appearance?.hat) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return { nickname: '主厨一号', appearance: { color: '#ff7b7b', hat: 'chef_hat' } };
  }

  getStarsMap(): Record<number, number> {
    return this.loadStars();
  }

  playRoundStartCeremony(onBeep: (kind: 'countdown' | 'go_bell') => void): void {
    this.clearBannerTimers();
    const steps: Array<{ delay: number; text: string; sound: 'countdown' | 'go_bell'; go?: boolean }> = [
      { delay: 0, text: '3', sound: 'countdown' },
      { delay: 520, text: '2', sound: 'countdown' },
      { delay: 1040, text: '1', sound: 'countdown' },
      { delay: 1560, text: '🔥 开火营业！', sound: 'go_bell', go: true },
    ];
    for (const s of steps) {
      const id = window.setTimeout(() => {
        this.roundBanner.textContent = s.text;
        this.roundBanner.classList.remove('hidden', 'go-pop', 'num-pop');
        void this.roundBanner.offsetWidth;
        this.roundBanner.classList.add(s.go ? 'go-pop' : 'num-pop');
        onBeep(s.sound);
      }, s.delay);
      this.bannerTimers.push(id);
    }
    const hideId = window.setTimeout(() => {
      this.roundBanner.classList.add('hidden');
    }, 2350);
    this.bannerTimers.push(hideId);
  }

  showTimesUpBanner(): void {
    this.clearBannerTimers();
    this.roundBanner.textContent = '🔔 停火时间到！';
    this.roundBanner.classList.remove('hidden', 'num-pop');
    this.roundBanner.classList.add('go-pop');
    const id = window.setTimeout(() => this.roundBanner.classList.add('hidden'), 1400);
    this.bannerTimers.push(id);
  }

  private clearBannerTimers(): void {
    for (const id of this.bannerTimers) clearTimeout(id);
    this.bannerTimers = [];
  }

  private saveProfile(): void {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(this.profile));
    } catch {
      // ignore
    }
  }

  private loadStars(): Record<number, number> {
    try {
      const raw = localStorage.getItem(STARS_KEY);
      return raw ? (JSON.parse(raw) as Record<number, number>) : {};
    } catch {
      return {};
    }
  }

  private saveBestStars(levelId: number, stars: number): void {
    const map = this.loadStars();
    if ((map[levelId] ?? 0) < stars) {
      map[levelId] = stars;
      try {
        localStorage.setItem(STARS_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
    }
  }

  private saveBestScore(levelId: number, score: number): { isNewRecord: boolean; bestScore: number } {
    let map: Record<number, number> = {};
    try {
      const raw = localStorage.getItem(SCORES_KEY);
      if (raw) map = JSON.parse(raw) as Record<number, number>;
    } catch {
      map = {};
    }
    const prev = map[levelId] ?? 0;
    const isNewRecord = score > 0 && score > prev;
    if (isNewRecord) {
      map[levelId] = score;
      try {
        localStorage.setItem(SCORES_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
    }
    return { isNewRecord, bestScore: Math.max(prev, score) };
  }

  showToast(message: string, durationMs = 2600): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimer = null;
    }, durationMs);
  }

  setConnected(connected: boolean): void {
    this.connBadge.textContent = connected ? '● 已连接 3D 联机服' : '○ 重连服务器中…';
    this.connBadge.classList.toggle('online', connected);
    this.connBadge.classList.toggle('offline', !connected);
  }

  private setupHome(): void {
    this.nicknameInput.value = this.profile.nickname;
    this.nicknameInput.addEventListener('change', () => {
      this.profile.nickname = this.nicknameInput.value.trim() || '主厨一号';
      this.saveProfile();
    });

    const colorContainer = el<HTMLElement>('color-picker');
    const hatContainer = el<HTMLElement>('hat-picker');
    const preview = el<HTMLElement>('chef-preview');
    const previewHat = el<HTMLElement>('preview-hat');

    const renderPickers = () => {
      preview.style.background = safeColor(this.profile.appearance.color);
      previewHat.textContent = HATS.find((h) => h.id === this.profile.appearance.hat)?.icon ?? '👨‍🍳';

      colorContainer.innerHTML = '';
      for (const color of COLORS) {
        const btn = document.createElement('button');
        btn.className = `color-swatch ${this.profile.appearance.color === color ? 'selected' : ''}`;
        btn.style.background = color;
        btn.addEventListener('click', () => {
          this.profile.appearance.color = color;
          this.saveProfile();
          renderPickers();
        });
        colorContainer.appendChild(btn);
      }

      hatContainer.innerHTML = '';
      for (const h of HATS) {
        const btn = document.createElement('button');
        btn.className = `hat-chip ${this.profile.appearance.hat === h.id ? 'selected' : ''}`;
        btn.textContent = `${h.icon} ${h.label}`;
        btn.addEventListener('click', () => {
          this.profile.appearance.hat = h.id;
          this.saveProfile();
          renderPickers();
        });
        hatContainer.appendChild(btn);
      }
    };
    renderPickers();

    el<HTMLButtonElement>('btn-create-room').addEventListener('click', () => {
      this.handlers.onCreateRoom(this.getProfile());
    });

    el<HTMLButtonElement>('btn-join-room').addEventListener('click', () => {
      const code = this.roomCodeInput.value.trim().toUpperCase();
      if (code.length !== 4) {
        this.showToast('请输入 4 位房间号');
        return;
      }
      this.handlers.onJoinRoom(code, this.getProfile());
    });

    el<HTMLButtonElement>('dismiss-portrait-btn').addEventListener('click', () => {
      el<HTMLElement>('portrait-guard').classList.add('dismissed');
    });
  }

  private setupLobby(): void {
    el<HTMLButtonElement>('btn-copy-link').addEventListener('click', async () => {
      if (!this.lastRoom) return;
      const url = `${window.location.origin}/?room=${this.lastRoom.code}`;
      try {
        await navigator.clipboard.writeText(url);
        this.showToast('链接已复制，快发给对象！');
      } catch {
        this.showToast(`邀请房间号：${this.lastRoom.code}`);
      }
    });

    el<HTMLButtonElement>('btn-leave-room').addEventListener('click', () => {
      this.handlers.onLeaveRoom();
      this.showHome();
    });

    el<HTMLButtonElement>('btn-ready').addEventListener('click', () => this.handlers.onToggleReady());
    el<HTMLButtonElement>('btn-start-match').addEventListener('click', () => {
      const room = this.lastRoom;
      if (!room) return;
      const isHost = this.localSeat === room.hostSeat;
      if (!isHost) {
        this.showToast('由房主点击开始营业哦～');
        return;
      }
      if (room.players.length < 2) {
        this.showToast('对象还没进房哦！点旁边黄色「单人练习」可马上试玩～', 3200);
        return;
      }
      const partner = room.players.find((p) => p.seat !== this.localSeat);
      if (!partner || !partner.connected) {
        this.showToast('对方当前不在线，请稍等对方重连～');
        return;
      }
      if (!partner.ready) {
        this.showToast('请等对象先点一下「✅ 准备」就能开火啦！');
        return;
      }
      const me = room.players.find((p) => p.seat === this.localSeat);
      if (me && !me.ready) {
        this.handlers.onToggleReady();
      }
      this.handlers.onStartMatch(false);
    });
    el<HTMLButtonElement>('btn-start-solo').addEventListener('click', () => this.handlers.onStartMatch(true));
  }

  private setupGameControls(): void {
    const emoteBar = el<HTMLElement>('emote-bar');
    emoteBar.innerHTML = '';
    for (const id of [1, 2, 3, 4, 5] as EmoteId[]) {
      const def = EMOTE_DEFS[id];
      const btn = document.createElement('button');
      btn.className = 'emote-btn';
      btn.title = def.text;
      btn.textContent = def.icon;
      bindInstantTouch(btn, () => this.handlers.onEmote(id));
      emoteBar.appendChild(btn);
    }

    bindInstantTouch(el<HTMLButtonElement>('btn-interact'), () => this.handlers.onInteractTouch());
    bindInstantTouch(this.btnDashThrow, () => this.handlers.onDashThrowTouch());
    bindInstantTouch(this.btnSwitchChef, () => this.handlers.onSwitchChefTouch());

    this.btnMute.addEventListener('click', () => {
      const muted = this.handlers.onToggleMute();
      this.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.btnPerfMode.addEventListener('click', () => {
      const fast = this.handlers.onToggleFastMode();
      this.btnPerfMode.textContent = fast ? '⚡' : '✨';
      this.showToast(fast ? '⚡ 已切换至流畅模式（省电稳帧）' : '✨ 已切换至精致画质（暖光泛光）', 1800);
    });

    el<HTMLButtonElement>('btn-game-exit').addEventListener('click', () => {
      this.recipeAtlasCard.classList.add('hidden');
      this.handlers.onReturnToLobby();
    });

    this.btnToggleOrders.addEventListener('click', () => {
      this.ordersMini = !this.ordersMini;
      this.hudOrders.classList.toggle('orders-mini', this.ordersMini);
      this.btnToggleOrders.textContent = this.ordersMini ? '👁' : '📋';
      this.showToast(this.ordersMini ? '订单栏已精简收起（再点恢复）' : '订单栏已展开', 1400);
    });

    el<HTMLButtonElement>('btn-recipe-guide').addEventListener('click', () => {
      this.recipeAtlasCard.classList.toggle('hidden');
    });
    el<HTMLButtonElement>('btn-close-recipe').addEventListener('click', () => {
      this.recipeAtlasCard.classList.add('hidden');
    });

    this.btnEndEarly.addEventListener('click', () => {
      this.handlers.onEndEarly();
    });

    this.btnNextLevel.addEventListener('click', () => {
      const nextId = this.lastSummaryLevelId + 1;
      if (getLevelById(nextId)) {
        this.resultsOverlay.classList.add('hidden');
        this.handlers.onNextLevel(nextId);
      }
    });

    el<HTMLButtonElement>('btn-rematch').addEventListener('click', () => {
      this.handlers.onRematch();
    });

    el<HTMLButtonElement>('btn-switch-level').addEventListener('click', () => {
      this.resultsOverlay.classList.add('hidden');
      this.handlers.onReturnToLobby();
    });
  }

  showHome(): void {
    this.lastRoom = null;
    this.screenHome.classList.remove('hidden');
    this.screenLobby.classList.add('hidden');
    this.screenGame.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.resultsOverlay.classList.add('hidden');
  }

  renderRoom(room: RoomState, localSeat: 0 | 1): void {
    this.lastRoom = room;
    this.localSeat = localSeat;

    if (room.phase === 'lobby') {
      this.hudOrders.innerHTML = '';
      this.recipeAtlasCard.classList.add('hidden');
      this.heartBoostPill.classList.add('hidden');
      this.lowPlatePill.classList.add('hidden');
      this.screenHome.classList.add('hidden');
      this.screenLobby.classList.remove('hidden');
      this.screenGame.classList.add('hidden');
      this.pauseOverlay.classList.add('hidden');
      this.resultsOverlay.classList.add('hidden');
      this.renderLobbyContent(room, localSeat);
      return;
    }

    this.screenHome.classList.add('hidden');
    this.screenLobby.classList.add('hidden');
    this.screenGame.classList.remove('hidden');
    if (room.phase === 'playing') {
      this.resultsOverlay.classList.add('hidden');
    }

    if (room.phase === 'paused') {
      this.pauseOverlay.classList.remove('hidden');
      this.pauseTitle.textContent = `等待 ${room.disconnectedName ?? '对方'} 回到厨房…`;
      this.pauseDesc.textContent = '整局已自动暂停，不会糊锅着火';
      this.pauseCountdown.textContent = `${Math.ceil(room.pauseRemainingSec)}s`;
      this.btnEndEarly.classList.remove('hidden');
    } else if (room.phase === 'resuming') {
      this.pauseOverlay.classList.remove('hidden');
      this.pauseTitle.textContent = '对方已归队！准备继续营业';
      this.pauseDesc.textContent = '握好锅铲，马上恢复厨房节奏';
      this.pauseCountdown.textContent = `${Math.max(1, Math.ceil(room.resumeCountdownSec))}`;
      this.btnEndEarly.classList.add('hidden');
    } else {
      this.pauseOverlay.classList.add('hidden');
    }
  }

  private renderLobbyContent(room: RoomState, localSeat: 0 | 1): void {
    el<HTMLElement>('lobby-room-code').textContent = room.code;

    const playersWrap = el<HTMLElement>('lobby-players');
    playersWrap.innerHTML = '';
    for (const seat of [0, 1] as const) {
      const p = room.players.find((pl) => pl.seat === seat);
      const card = document.createElement('div');
      if (!p) {
        card.className = 'player-slot empty';
        card.textContent = '等待另一半加入房间…（也可直接点下方单人练习）';
      } else {
        const hatIcon = HATS.find((h) => h.id === p.appearance.hat)?.icon ?? '👨‍🍳';
        card.className = 'player-slot';

        const avatar = document.createElement('div');
        avatar.className = 'slot-avatar';
        avatar.style.background = safeColor(p.appearance.color);
        avatar.textContent = hatIcon;

        const info = document.createElement('div');
        info.className = 'slot-info';
        const nameEl = document.createElement('div');
        nameEl.className = 'slot-name';
        nameEl.textContent = `${p.nickname}${p.seat === room.hostSeat ? ' 👑' : ''}${p.seat === localSeat ? ' (你)' : ''}`;
        info.appendChild(nameEl);

        const readyEl = document.createElement('span');
        readyEl.className = `ready-tag ${p.ready ? 'ready' : 'wait'}`;
        readyEl.textContent = p.ready ? '已准备' : '未准备';

        card.append(avatar, info, readyEl);
      }
      playersWrap.appendChild(card);
    }

    const starsMap = this.loadStars();
    const totalStars = LEVELS.reduce((acc, l) => acc + Math.min(3, starsMap[l.id] ?? 0), 0);
    const platCount = LEVELS.filter((l) => (starsMap[l.id] ?? 0) >= 4).length;
    el<HTMLElement>('lobby-total-stars').textContent =
      platCount > 0
        ? `⭐ ${totalStars}/${LEVELS.length * 3} · ✦${platCount}`
        : `⭐ ${totalStars} / ${LEVELS.length * 3}`;

    const isHost = localSeat === room.hostSeat;
    const diffPicker = el<HTMLElement>('difficulty-picker');
    diffPicker.innerHTML = '';
    const activeDiff: DifficultyMode = room.difficulty ?? 'normal';
    for (const d of DIFFICULTIES) {
      const btn = document.createElement('button');
      btn.className = `diff-chip ${activeDiff === d.id ? 'active' : ''}`;
      btn.textContent = d.label;
      btn.title = d.tip;
      btn.addEventListener('click', () => {
        if (isHost) this.handlers.onSelectDifficulty(d.id);
        else this.showToast('由房主切换厨房难度哦');
      });
      diffPicker.appendChild(btn);
    }

    const levelList = el<HTMLElement>('level-list');
    levelList.innerHTML = '';
    for (const lvl of LEVELS) {
      const best = starsMap[lvl.id] ?? 0;
      const starStr = best >= 4 ? '★★★✦' : '★'.repeat(best) + '☆'.repeat(3 - best);
      const card = document.createElement('button');
      card.className = `level-card ${room.levelId === lvl.id ? 'selected' : ''}`;

      const top = document.createElement('div');
      top.className = 'level-card-top';
      const title = document.createElement('span');
      title.textContent = `${lvl.worldCode} ${lvl.name}`;
      const stars = document.createElement('span');
      stars.className = `level-stars ${best >= 4 ? 'platinum' : ''}`;
      stars.textContent = starStr;
      top.append(title, stars);

      const metaRow = document.createElement('div');
      metaRow.className = 'level-meta-row';
      const gimmickSpan = document.createElement('span');
      gimmickSpan.className = 'gimmick-badge';
      gimmickSpan.textContent = lvl.gimmickTag;
      const goalSpan = document.createElement('span');
      goalSpan.className = 'goal-badge';
      goalSpan.textContent = `★${lvl.starThresholds[0]} ★★★${lvl.starThresholds[2]}`;
      metaRow.append(gimmickSpan, goalSpan);

      const sub = document.createElement('div');
      sub.className = 'level-sub';
      sub.textContent = lvl.clearRuleText;

      const dishesRow = document.createElement('div');
      dishesRow.className = 'level-dishes';
      for (const dishId of lvl.orderPool) {
        const wrap = document.createElement('span');
        wrap.className = 'level-dish-mini';
        wrap.title = DISH_RECIPES[dishId].name;
        wrap.innerHTML = DISH_SVGS[dishId];
        dishesRow.appendChild(wrap);
      }

      card.append(top, metaRow, sub, dishesRow);
      card.addEventListener('click', () => {
        if (isHost) this.handlers.onSelectLevel(lvl.id);
        else this.showToast('由房主切换关卡哦');
      });
      levelList.appendChild(card);
      if (room.levelId === lvl.id) {
        requestAnimationFrame(() => {
          const left = card.offsetLeft - (levelList.clientWidth - card.clientWidth) / 2;
          levelList.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
        });
      }
    }

    const me = room.players.find((p) => p.seat === localSeat);
    const btnReady = el<HTMLButtonElement>('btn-ready');
    btnReady.textContent = me?.ready ? '↩ 取消准备' : '✅ 准备';

    const btnStart = el<HTMLButtonElement>('btn-start-match');
    const partnerReady =
      room.players.length === 2 &&
      room.players.every((p) => p.connected && (p.seat === room.hostSeat || p.ready));
    btnStart.disabled = false;
    btnStart.classList.toggle('btn-muted', !isHost || !partnerReady);
    btnStart.textContent = !isHost
      ? '等待房主开局'
      : room.players.length < 2
        ? '🔥 双人营业 (等对象)'
        : partnerReady
          ? '🔥 开始双人营业'
          : '🔥 双人营业 (等准备)';

    const btnSolo = el<HTMLButtonElement>('btn-start-solo');
    btnSolo.classList.toggle('hidden', !isHost || room.players.length >= 2);
    btnSolo.textContent = '🧑‍🍳 单人马上开玩';
  }

  renderHud(snapshot: GameSnapshot, localSeat: 0 | 1): void {
    const prepRem = snapshot.prepTimeRemaining ?? 0;
    if (prepRem > 0.05) {
      this.hudTimerText.textContent = `备菜 ${Math.ceil(prepRem)}s`;
      this.hudTimer.classList.add('prep-mode');
      this.hudTimer.classList.remove('urgent');
    } else {
      const mins = Math.floor(snapshot.timeRemaining / 60);
      const secs = Math.floor(snapshot.timeRemaining % 60);
      this.hudTimerText.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      this.hudTimer.classList.remove('prep-mode');
      this.hudTimer.classList.toggle('urgent', snapshot.timeRemaining <= 30);
    }
    this.finalTenVignette.classList.toggle(
      'hidden',
      !(prepRem <= 0 && snapshot.timeRemaining <= 10 && snapshot.timeRemaining > 0)
    );

    if (snapshot.score !== this.lastShownScore) {
      const gained = snapshot.score > this.lastShownScore;
      this.lastShownScore = snapshot.score;
      this.hudScore.textContent = String(snapshot.score);
      if (gained) {
        this.hudScore.classList.remove('score-pop');
        void this.hudScore.offsetWidth;
        this.hudScore.classList.add('score-pop');
        if (this.scorePopTimer !== null) clearTimeout(this.scorePopTimer);
        this.scorePopTimer = window.setTimeout(() => this.hudScore.classList.remove('score-pop'), 380);
      }
    }
    if (snapshot.combo >= 2) {
      this.hudCombo.textContent = snapshot.combo >= 3 ? `🔥FEVER x${snapshot.combo}` : `🔥x${snapshot.combo}`;
      this.hudCombo.classList.toggle('fever', snapshot.combo >= 3);
      this.hudCombo.classList.remove('hidden');
    } else {
      this.hudCombo.classList.remove('fever');
      this.hudCombo.classList.add('hidden');
    }

    // Heart boost live banner
    const hb = snapshot.heartBoostTimer ?? 0;
    if (hb > 0.05) {
      this.heartBoostPill.textContent = `💕 甜蜜默契加速 ${Math.ceil(hb)}s (+移速/+切洗)`;
      this.heartBoostPill.classList.remove('hidden');
    } else {
      this.heartBoostPill.classList.add('hidden');
    }

    // Community QoL: warn when 0 clean empty plates remain & dirty plates need washing!
    let cleanEmptyPlates = 0;
    let dirtyPlates = 0;
    const countPlate = (item: GameSnapshot['tiles'][0]['item']) => {
      if (item?.kind !== 'plate') return;
      if (item.dirty) dirtyPlates++;
      else if (item.contents.length === 0) cleanEmptyPlates++;
    };
    for (const t of snapshot.tiles) countPlate(t.item);
    for (const c of snapshot.chefs) countPlate(c.holding);
    for (const fi of snapshot.floorItems) countPlate(fi.item);
    this.lowPlatePill.classList.toggle('hidden', !(cleanEmptyPlates === 0 && dirtyPlates > 0));

    // Live 1/2/3 star progress bar & sync in-game Recipe Atlas card when level changes
    const lvl = getLevelById(snapshot.levelId);
    if (lvl) {
      if (this.currentAtlasLevelId !== lvl.id) {
        this.currentAtlasLevelId = lvl.id;
        this.recipeAtlasTitle.textContent = `📖 ${lvl.name} · 食谱图鉴`;
        this.recipeAtlasList.innerHTML = '';
        for (const dishId of lvl.orderPool) {
          const row = document.createElement('div');
          row.className = 'recipe-atlas-row';
          const ico = document.createElement('span');
          ico.className = 'recipe-atlas-ico';
          ico.innerHTML = DISH_SVGS[dishId];
          const txt = document.createElement('div');
          txt.className = 'recipe-atlas-txt';
          txt.textContent = DISH_STEPS_HINT[dishId] ?? DISH_RECIPES[dishId].name;
          row.append(ico, txt);
          this.recipeAtlasList.appendChild(row);
        }
      }
      const [s1, s2, s3, s4] = snapshot.soloMode
        ? lvl.soloStarThresholds
        : [lvl.starThresholds[0], lvl.starThresholds[1], lvl.starThresholds[2], lvl.platinumThreshold];
      const stars =
        snapshot.score >= s4 ? 4 : snapshot.score >= s3 ? 3 : snapshot.score >= s2 ? 2 : snapshot.score >= s1 ? 1 : 0;
      const pct = Math.min(100, (snapshot.score / (stars >= 3 ? s4 : s3)) * 100);
      this.hudStarFill.style.width = `${pct}%`;
      this.hudStarFill.classList.toggle('platinum', stars >= 4);
      this.hudStarIcons.textContent = stars >= 4 ? '★★★✦' : '★'.repeat(stars) + '☆'.repeat(3 - stars);
      this.hudStarIcons.classList.toggle('platinum', stars >= 4);
      if (stars === 0) {
        this.hudNextStar.textContent = `距★过关还差 ${Math.max(0, s1 - snapshot.score)}`;
      } else if (stars === 1) {
        this.hudNextStar.textContent = `✓已过关 · ★★差 ${Math.max(0, s2 - snapshot.score)}`;
      } else if (stars === 2) {
        this.hudNextStar.textContent = `★★ · ★★★差 ${Math.max(0, s3 - snapshot.score)}`;
      } else if (stars === 3) {
        this.hudNextStar.textContent = `★★★ · ✦4星差 ${Math.max(0, s4 - snapshot.score)}`;
      } else {
        this.hudNextStar.textContent = '✦ 传说4星白金厨神!';
      }
    }

    this.btnSwitchChef.classList.toggle('hidden', !snapshot.soloMode);

    const activeSeat = snapshot.soloMode ? snapshot.activeSoloChef : localSeat;
    const chef = snapshot.chefs[activeSeat];
    const hint = chef.interactHint || '交互';
    this.interactLabel.textContent = hint;
    this.interactIcon.textContent = interactHintIcon(hint);
    const isActionReady =
      hint.includes('出餐') ||
      hint.includes('切菜') ||
      hint.includes('装盘') ||
      hint.includes('下锅') ||
      hint.includes('烤') ||
      hint.includes('蒸') ||
      hint.includes('洗') ||
      hint.includes('灭火') ||
      hint.includes('交换');
    this.btnInteract.classList.toggle('action-ready', isActionReady);

    const canThrow =
      chef.holding?.kind === 'ingredient' &&
      (chef.holding.state === 'raw' || chef.holding.state === 'chopped');
    this.btnDashThrow.classList.toggle('throw-mode', canThrow);
    this.dashIcon.textContent = canThrow ? '🎯' : '💨';
    this.dashLabel.textContent = canThrow
      ? `扔${INGREDIENT_META[chef.holding!.kind === 'ingredient' ? chef.holding!.ingredient : 'tomato'].label}`
      : '冲刺';

    // Reconcile hanging Overcooked paper order tickets in place by unique match+dish key
    const orderKey = (o: { id: string; dishId: string }) => `${snapshot.levelId}:${o.id}:${o.dishId}`;
    const activeKeys = new Set(snapshot.orders.map(orderKey));
    for (const child of Array.from(this.hudOrders.children)) {
      const k = (child as HTMLElement).dataset.orderKey;
      if (!k || !activeKeys.has(k)) child.remove();
    }

    for (let idx = 0; idx < snapshot.orders.length; idx++) {
      const ord = snapshot.orders[idx];
      const key = orderKey(ord);
      const recipe = DISH_RECIPES[ord.dishId];
      const pct = Math.max(0, Math.min(100, (ord.timeRemaining / ord.maxTime) * 100));
      const barColor = pct > 50 ? '#2ec4b6' : pct > 25 ? '#ffbe0b' : '#e63946';

      let ticket = this.hudOrders.querySelector<HTMLElement>(`[data-order-key="${key}"]`);
      if (!ticket) {
        ticket = document.createElement('div');
        ticket.className = 'order-ticket';
        ticket.dataset.orderKey = key;

        const prioBadge = document.createElement('span');
        prioBadge.className = 'priority-pill';
        prioBadge.textContent = '★优先连击';
        ticket.appendChild(prioBadge);

        const barBg = document.createElement('div');
        barBg.className = 'ticket-bar-bg';
        const barFill = document.createElement('div');
        barFill.className = 'ticket-bar-fill';
        barBg.appendChild(barFill);

        const head = document.createElement('div');
        head.className = 'ticket-head';
        const iconSpan = document.createElement('span');
        iconSpan.className = 'ticket-dish-icon';
        iconSpan.innerHTML = DISH_SVGS[ord.dishId];
        const nameDiv = document.createElement('div');
        nameDiv.className = 'ticket-name';
        nameDiv.textContent = recipe.name;
        head.append(iconSpan, nameDiv);

        const ingsDiv = document.createElement('div');
        ingsDiv.className = 'ticket-tabs';
        for (const comp of recipe.requiredItems) {
          const badge = COMP_BADGES[comp];
          const tab = document.createElement('div');
          tab.className = 'ing-tab';
          const dot = document.createElement('span');
          dot.className = 'ing-dot';
          dot.style.background = badge.dot;
          const lbl = document.createElement('span');
          lbl.textContent = badge.label;
          tab.append(dot, lbl);
          if (badge.prep) {
            const prep = document.createElement('span');
            prep.className = 'ing-prep';
            prep.textContent = badge.prep;
            tab.appendChild(prep);
          }
          ingsDiv.appendChild(tab);
        }

        const cardBody = document.createElement('div');
        cardBody.className = 'ticket-main';
        cardBody.append(barBg, head);

        ticket.append(cardBody, ingsDiv);
        ticket.title = '点击查看这道菜的做法步骤';
        ticket.addEventListener('click', () => {
          const tip = DISH_STEPS_HINT[ord.dishId];
          if (tip) this.showToast(tip, 3600);
        });
        this.hudOrders.appendChild(ticket);
      }

      ticket.classList.toggle('priority', idx === 0);
      ticket.classList.toggle('panic', pct <= 25);
      const fill = ticket.querySelector<HTMLElement>('.ticket-bar-fill');
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.style.background = barColor;
      }
    }
  }

  showResults(summary: MatchSummary): void {
    this.saveBestStars(summary.levelId, summary.stars);
    const { isNewRecord, bestScore } = this.saveBestScore(summary.levelId, summary.score);
    this.recipeAtlasCard.classList.add('hidden');
    this.resultsOverlay.classList.remove('hidden');

    const verdict = el<HTMLElement>('results-verdict');
    verdict.className = `verdict-stamp ${summary.passed ? (summary.stars >= 4 ? 'platinum' : 'passed') : 'failed'}`;
    verdict.textContent =
      summary.stars >= 4
        ? '✦ 传说 4 星白金通关！'
        : summary.passed
          ? `🎉 ${summary.worldCode} 过关成功！`
          : `💔 未达 1★ 过关线（需 ${summary.thresholds[0]} 分）`;

    const egg = el<HTMLElement>('results-easter-egg');
    if (summary.duoEasterEggTitle) {
      egg.textContent = `✨ ${summary.duoEasterEggTitle} ✨`;
      egg.classList.remove('hidden');
    } else if (isNewRecord) {
      egg.textContent = '🎉 打破本关历史最高分！ 🎉';
      egg.classList.remove('hidden');
    } else {
      egg.classList.add('hidden');
    }

    el<HTMLElement>('results-level-title').textContent = `${summary.worldCode} ${summary.levelName} · 营业结算`;
    const starsEl = el<HTMLElement>('results-stars');
    starsEl.textContent =
      summary.stars >= 4 ? '★ ★ ★ ✦' : '★'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);
    starsEl.classList.toggle('platinum', summary.stars >= 4);

    // Authentic Overcooked! 2 Itemized Receipt Ledger
    const [t1, t2, t3, t4] = summary.thresholds;
    const receipt = el<HTMLElement>('results-receipt');
    receipt.innerHTML = '';
    const rows: Array<[string, string, string]> = [
      [`已交付订单 (${summary.ordersCompleted}单)`, `+${summary.ordersBaseScore}`, 'pos'],
      [`顺序连击 & 小费奖励 (最高x${Math.max(1, summary.maxCombo)})`, `+${summary.tipsBonusScore}`, 'tip'],
      [`漏单 / 上错菜扣分 (${summary.ordersMissed}漏单)`, summary.failedPenaltyScore > 0 ? `-${summary.failedPenaltyScore}` : '0', summary.failedPenaltyScore > 0 ? 'neg' : ''],
    ];
    for (const [label, val, cls] of rows) {
      const row = document.createElement('div');
      row.className = 'receipt-row';
      const l = document.createElement('span');
      l.textContent = label;
      const v = document.createElement('strong');
      v.className = cls;
      v.textContent = val;
      row.append(l, v);
      receipt.appendChild(row);
    }

    el<HTMLElement>('results-score-line').textContent =
      `最终总分 ${summary.score}${isNewRecord ? ' (新纪录!)' : ` (纪录 ${bestScore})`} ｜ 星级线 ★${t1} · ★★${t2} · ★★★${t3} · ✦${t4}`;

    const wrap = el<HTMLElement>('results-players');
    wrap.innerHTML = '';
    for (const p of summary.players) {
      const card = document.createElement('div');
      card.className = 'result-player-card';

      const nameDiv = document.createElement('div');
      nameDiv.className = 'slot-name';
      nameDiv.textContent = p.nickname;

      const badgeDiv = document.createElement('div');
      badgeDiv.className = 'badge-pill';
      badgeDiv.textContent = `${p.badge.icon} ${p.badge.title}`;

      const statsDiv = document.createElement('div');
      statsDiv.className = 'result-stats';
      statsDiv.append(
        document.createTextNode(p.badge.description),
        document.createElement('br'),
        document.createTextNode(
          `出餐 ${p.stats.dishesServed} · 切菜 ${p.stats.chops} · 传菜 ${p.stats.throwsCaught} · 互撞 ${p.stats.bumps} · 着火 ${p.stats.firesCaused}`
        )
      );

      card.append(nameDiv, badgeDiv, statsDiv);
      wrap.appendChild(card);
    }

    const isHost = this.lastRoom ? this.localSeat === this.lastRoom.hostSeat : true;
    this.lastSummaryLevelId = summary.levelId;
    const rematchBtn = el<HTMLButtonElement>('btn-rematch');
    rematchBtn.disabled = !isHost;
    rematchBtn.textContent = summary.passed ? '🔥 再刷高星' : '🔥 再来一局冲1★';
    const nextLvl = getLevelById(summary.levelId + 1);
    this.btnNextLevel.classList.toggle('hidden', !isHost || !nextLvl);
    if (nextLvl) {
      this.btnNextLevel.textContent = summary.passed
        ? `➡️ 下一关 ${nextLvl.worldCode}`
        : `⏭️ 试玩 ${nextLvl.worldCode}`;
    }
  }
}
