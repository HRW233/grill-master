/**
 * GRILL MASTER — game orchestration.
 * Owns the renderer, the interaction model (tongs + drag/drop), the cooking
 * loop, flare-ups, serving, rounds and the HUD wiring.
 */
import * as THREE from 'three';
import { World, PLATE_INFO } from './scene/world';
import { Grill } from './scene/grill';
import { PostFX } from './scene/post';
import { Tongs } from './scene/tongs';
import { Particles } from './systems/particles';
import { OrderBoard } from './systems/orders';
import { FoodItem, type ItemSurface } from './food/FoodItem';
import { FOODS, idealStage, type FoodDef, type FoodId } from './food/foods';
import { RawTray } from './food/tray';
import { HUD, type Action, type DialInfo } from './ui/hud';
import { Screens } from './ui/screens';
import { AudioEngine } from './audio/audio';

type State = 'title' | 'howto' | 'playing' | 'paused' | 'scorecard';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const BEST_KEY = 'grillmaster.best';
const SEEN_KEY = 'grillmaster.seen';

interface Plated {
  item: FoodItem;
  t: number;
}

export class Game {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private post: PostFX;
  private world: World;
  private grill: Grill;
  private particles: Particles;
  private tongs: Tongs;
  private tray: RawTray;
  private hud: HUD;
  private screens: Screens;
  private audio = new AudioEngine();
  private board = new OrderBoard();

  private items: FoodItem[] = [];
  private held: FoodItem | null = null;
  private hovered: FoodItem | null = null;
  private hoveredTray: FoodId | null = null;
  private plated: Plated[] = [];

  private state: State = 'title';
  private howToReturn: 'title' | 'pause' = 'title';
  private seenHowTo = false;
  private best = 0;
  private phoneStart = false;
  private phoneMode = false;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(0, 0);
  private pointerClient = new THREE.Vector2(0, 0);
  private counterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.004);
  private counterPoint = new THREE.Vector3(0, 1.004, 0);
  private heldFloorY = 1.004;

  private grabFrom = new THREE.Vector3();
  private grabT = 1;
  private grabGesture = false;
  private grabMoved = false;
  private grabStart = new THREE.Vector2();
  private dropArmed = false;

  private lookDrag = false;
  private lookStart = new THREE.Vector2();
  private dragYaw = 0;
  private dragPitch = 0;
  private yaw = 0;
  private pitch = 0;

  private basePos = new THREE.Vector3(0, 1.98, 2.45);
  private lookAt = new THREE.Vector3(0, 1.02, 0.02);
  private portrait = false;

  private quality: 'high' | 'low';
  private cooldowns = { spray: 0, season: 0, plate: 0 };
  private emitTimers = new WeakMap<FoodItem, number>();
  private warned = new WeakSet<FoodItem>();
  private serveTimer = -1;
  private roundOver = false;
  private elapsed = 0;
  private last = 0;
  private shake = 0;
  private sizzleSum = 0;
  private sizzleClock = 0;
  private frameAcc = 0;
  private frameCount = 0;
  private fps = 60;
  private dprCap: number;
  private degraded = false;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.quality = Game.detectQuality();
    this.dprCap = this.quality === 'high' ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.5);

    this.best = Game.readNumber(BEST_KEY, 0);
    try {
      this.seenHowTo = localStorage.getItem(SEEN_KEY) === '1';
    } catch {
      this.seenHowTo = false;
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality === 'high',
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(this.dprCap);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    // the final post pass writes sRGB itself
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    this.scene.background = new THREE.Color(0x081020);
    this.camera = new THREE.PerspectiveCamera(56, 1, 0.1, 120);

    this.post = new PostFX(this.renderer, this.scene, this.camera);
    this.post.setQuality(this.quality);

    this.world = new World(this.scene, this.renderer, this.quality);
    this.grill = new Grill(this.scene);
    this.particles = new Particles(this.scene);
    this.particles.budget = this.quality === 'high' ? 1 : 0.55;
    this.tongs = new Tongs();
    this.tongs.addTo(this.scene);
    this.tray = new RawTray(this.scene);

    this.hud = new HUD(uiRoot, this.handleAction);
    this.screens = new Screens(uiRoot, {
      onPlay: this.startRound,
      onPlayMobile: this.startRoundMobile,
      onHowTo: () => this.showHowTo('title'),
      onResume: () => this.togglePause(false),
      onRestart: this.startRound,
      onQuit: this.quitToTitle,
      onHowToBack: () => {
        if (this.howToReturn === 'title') {
          this.quitToTitle();
        } else {
          this.state = 'paused';
          this.screens.showPause(this.audio.muted);
        }
      },
      onMute: () => this.toggleMute(),
    });

    this.hud.setMuted(this.audio.muted);
    this.resize();
    this.bindInput();
    this.setupTitleScene();
  }

  private static detectQuality(): 'high' | 'low' {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const small = Math.min(window.innerWidth, window.innerHeight) < 760;
    return coarse || small ? 'low' : 'high';
  }

  private static readNumber(key: string, fallback: number): number {
    try {
      const v = Number(localStorage.getItem(key));
      return Number.isFinite(v) ? v : fallback;
    } catch {
      return fallback;
    }
  }

  boot(): void {
    this.screens.showTitle(this.best);
    this.hud.show(false);
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  /* -------------------------------------------------------------- input */

  private bindInput(): void {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => window.setTimeout(() => this.resize(), 120));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.togglePause(true);
    });

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.state === 'playing') this.handleAction('flip');
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (this.state === 'playing') {
        if (e.key === '1') this.handleAction('spray');
        else if (e.key === '2') this.handleAction('season');
        else if (e.key === '3') this.handleAction('flip');
        else if (e.key === '4') this.handleAction('plate');
        else if (e.key.toLowerCase() === 'f') this.handleAction('flip');
        else if (e.key.toLowerCase() === 'q') this.handleAction('rake');
        else if (e.key.toLowerCase() === 'm') this.toggleMute();
        else if (e.key === 'Escape') this.togglePause(true);
      } else if (this.state === 'paused' && e.key === 'Escape') {
        this.togglePause(false);
      }
    });
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerClient.set(e.clientX, e.clientY);
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.sampleCounter();
  }

  private sampleCounter(): void {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.counterPlane, this.counterPoint)) {
      this.counterPoint.set(0, 1.004, 0);
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.state !== 'playing') return;
    this.audio.init();
    if (e.button === 2) return;
    this.updatePointer(e);

    if (e.button === 1) {
      this.beginLook(e);
      return;
    }

    if (this.held) {
      this.moveHeldToPointer();
      this.dropArmed = true;
      return;
    }

    const item = this.raycastItem();
    if (item) {
      this.grab(item);
      this.grabGesture = true;
      this.grabMoved = false;
      this.grabStart.set(e.clientX, e.clientY);
      this.canvas.setPointerCapture?.(e.pointerId);
      return;
    }

    const rawId = this.raycastTray();
    if (rawId) {
      const def = this.tray.take(rawId);
      if (def) {
        this.spawnHeld(def);
        this.grabGesture = true;
        this.grabMoved = false;
        this.grabStart.set(e.clientX, e.clientY);
        this.canvas.setPointerCapture?.(e.pointerId);
        return;
      }
    }

    this.beginLook(e);
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointer(e);

    if (this.lookDrag) {
      const dx = e.clientX - this.lookStart.x;
      const dy = e.clientY - this.lookStart.y;
      const yawMax = this.portrait ? 0.62 : 0.3;
      this.dragYaw = clamp(this.dragYaw - dx * 0.0028, -yawMax, yawMax);
      this.dragPitch = clamp(this.dragPitch + dy * 0.0016, -0.16, 0.16);
      return;
    }

    if (this.grabGesture && Math.hypot(e.clientX - this.grabStart.x, e.clientY - this.grabStart.y) > 8) {
      this.grabMoved = true;
    }

    if (this.state !== 'playing') return;

    if (this.held) {
      this.moveHeldToPointer();
    } else {
      const item = this.raycastItem();
      this.hovered = item;
      this.hoveredTray = item ? null : this.raycastTray();
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.lookDrag) {
      this.lookDrag = false;
    }
    if (this.state !== 'playing') {
      this.grabGesture = false;
      return;
    }
    this.updatePointer(e);

    if (this.grabGesture) {
      this.grabGesture = false;
      if (this.grabMoved) this.dropHeld();
      this.canvas.releasePointerCapture?.(e.pointerId);
      return;
    }

    if (this.held && this.dropArmed) {
      this.dropArmed = false;
      this.dropHeld();
    }
  };

  private beginLook(e: PointerEvent): void {
    this.lookDrag = true;
    this.lookStart.set(e.clientX, e.clientY);
  }

  private raycastItem(): FoodItem | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const roots = this.items.filter((i) => i.alive).map((i) => i.root);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (!hits.length) return null;
    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && !(obj.userData.item instanceof FoodItem)) obj = obj.parent;
    return (obj?.userData.item as FoodItem) ?? null;
  }

  private raycastTray(): FoodId | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = this.tray.hitObjects.filter(
      (o) => (o.parent as THREE.Object3D | null)?.visible !== false,
    );
    const hits = this.raycaster.intersectObjects(targets, false);
    if (!hits.length) return null;
    const obj = hits[0].object;
    return (obj.userData.foodId as FoodId) ?? null;
  }

  /* ------------------------------------------------------------ cooking */

  private grab(item: FoodItem): void {
    if (item.served) return;
    this.hovered = null;
    this.held = item;
    this.grabFrom.copy(item.pos);
    this.grabT = 0;
    item.pickUp();
    this.heldFloorY = this.floorFor(item.pos.x);
    item.heldFloorY = this.heldFloorY;
    this.dropArmed = false;
    this.audio.clink();
  }

  private spawnHeld(def: FoodDef): void {
    const item = new FoodItem(def, this.scene);
    item.root.userData.item = item;
    const pos = this.tray.slotPosition(def.id);
    item.pos.set(pos?.x ?? 0, 0.98 + def.h * 0.5, pos?.z ?? 0);
    item.surface = 'held';
    item.height = 0;
    this.items.push(item);
    this.held = item;
    this.grabFrom.copy(item.pos);
    this.grabT = 0;
    this.heldFloorY = 1.004;
    item.heldFloorY = this.heldFloorY;
    this.emitTimers.set(item, 0.6);
    this.dropArmed = false;
    this.audio.clink();
  }

  private floorFor(x: number): number {
    return x < -1.0 || x > 1.0 ? 0.968 : 1.004;
  }

  private moveHeldToPointer(): void {
    const item = this.held;
    if (!item) return;
    const p = this.counterPoint;
    let x = p.x;
    let z = p.z;
    if (x < -1.0) {
      x = clamp(x, -1.98, -1.1);
      z = clamp(z, -0.04, 0.36);
    } else if (x > 1.0) {
      x = clamp(x, 1.1, 1.88);
      z = clamp(z, -0.04, 0.36);
    } else {
      x = clamp(x, this.grill.bounds.minX - 0.04, this.grill.bounds.maxX + 0.04);
      z = clamp(z, this.grill.bounds.minZ - 0.04, this.grill.bounds.maxZ + 0.04);
    }
    this.heldFloorY = this.floorFor(x);
    const e = 1 - Math.pow(1 - this.grabT, 3);
    item.pos.x = THREE.MathUtils.lerp(this.grabFrom.x, x, e);
    item.pos.z = THREE.MathUtils.lerp(this.grabFrom.z, z, e);
  }

  private dropHeld(): void {
    const item = this.held;
    if (!item) return;
    this.held = null;
    const p = this.counterPoint;

    // plating zone?
    if (Math.hypot(p.x - PLATE_INFO.x, p.z - PLATE_INFO.z) < PLATE_INFO.radius * 1.7) {
      this.serveItem(item);
      return;
    }

    const target = this.resolveDrop(item.pos.x, item.pos.z);
    item.drop(target.x, target.z, target.surface, 0.55);
    this.audio.drop();
    this.particles.steamBurst(target.x, this.floorFor(target.x) + 0.03, target.z, 3, 0.5);
    if (target.surface === 'grate' && item.maxSide > 0.4) {
      this.particles.smokePuff(target.x, 1.1, target.z, 0.8, item.brownness);
    }
  }

  private resolveDrop(x: number, z: number): { x: number; z: number; surface: ItemSurface } {
    if (x < -1.0) return { x: clamp(x, -1.98, -1.1), z: clamp(z, -0.04, 0.36), surface: 'tray' };
    if (x > 1.0) return { x: clamp(x, 1.1, 1.88), z: clamp(z, -0.04, 0.36), surface: 'tray' };
    return {
      x: clamp(x, this.grill.bounds.minX, this.grill.bounds.maxX),
      z: clamp(z, this.grill.bounds.minZ, this.grill.bounds.maxZ),
      surface: 'grate',
    };
  }

  private serveItem(item: FoodItem): void {
    const res = this.board.serve(item);
    this.hud.flash('plate');

    if (!res.ticket) {
      this.hud.toast(`No ticket for ${item.def.short.toLowerCase()}`, 'bad');
      this.audio.bad();
      const y = PLATE_INFO.y + item.def.h * 0.5;
      item.surface = 'plate';
      item.pos.set(PLATE_INFO.x + 0.28, y, PLATE_INFO.z + 0.22);
      item.settled = true;
      this.held = null;
      return;
    }

    item.surface = 'plate';
    item.settled = true;
    item.pos.set(PLATE_INFO.x, PLATE_INFO.y + item.def.h * 0.5, PLATE_INFO.z);
    item.served = true;
    this.held = null;
    this.plated.push({ item, t: 0 });

    if (res.burnt) {
      this.hud.toast(`${item.def.short} burnt — ticket rejected`, 'bad');
      this.audio.bad();
      this.hud.combo(0, 'BURNT · COMBO LOST');
    } else {
      this.hud.combo(res.points, res.perfect ? `PERFECT · x${res.multiplier.toFixed(2)}` : `${Math.round(res.quality * 100)}% MATCH`);
      this.hud.toast(
        `${item.def.short} · ${item.label}${res.seasoned ? ' · seasoned' : ''}`,
        res.perfect ? 'good' : 'neutral',
      );
      if (res.perfect) this.audio.good();
      else this.audio.coin();
      this.particles.steamBurst(PLATE_INFO.x, PLATE_INFO.y + 0.06, PLATE_INFO.z, 8, 0.8);
    }

    if (this.board.finished) {
      this.hud.toast('Last ticket — shift over. Nice work.', 'good');
      this.queueRoundEnd();
    }
  }

  private queueRoundEnd(): void {
    if (this.roundOver) return;
    this.roundOver = true;
    this.serveTimer = 1.9;
  }

  private finishRound(): void {
    const s = this.board.summary;
    const isBest = s.score > this.best;
    if (isBest) {
      this.best = s.score;
      try {
        localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        /* ignore */
      }
    }
    this.state = 'scorecard';
    this.hud.show(false);
    this.audio.silenceSizzle();
    this.screens.showScorecard(s, this.best, isBest);
    this.audio.star();
  }

  /* ------------------------------------------------------------- actions */

  private handleAction = (a: Action): void => {
    if (a === 'mute') {
      this.toggleMute();
      return;
    }
    if (a === 'pause') {
      if (this.state === 'playing') this.togglePause(true);
      else if (this.state === 'paused') this.togglePause(false);
      return;
    }
    if (this.state !== 'playing') return;
    this.audio.init();
    this.hud.flash(a);

    switch (a) {
      case 'flip': {
        const item = this.held ?? this.hovered;
        if (!item) {
          this.hud.toast('Nothing in the tongs', 'neutral');
          return;
        }
        if (item.startFlip()) {
          this.audio.flip();
          this.particles.steamBurst(item.pos.x, item.pos.y + 0.03, item.pos.z, item.surface === 'grate' ? 9 : 3, 0.8);
          if (item.surface === 'grate') this.particles.sparks(item.pos.x, 1.02, item.pos.z, 3, 0.4);
        }
        break;
      }
      case 'season': {
        if (this.cooldowns.season > 0) return;
        const item = this.held ?? this.hovered;
        if (!item) {
          this.hud.toast('Grab a piece to season it', 'neutral');
          return;
        }
        if (!item.addSeasoning()) {
          this.hud.toast('That one is already seasoned', 'neutral');
          return;
        }
        this.cooldowns.season = 1.1;
        this.world.shakeSalt();
        this.audio.season();
        this.particles.seasoning(item.pos.x, item.pos.y, item.pos.z, Math.random() > 0.65);
        this.particles.seasoning(item.pos.x, item.pos.y, item.pos.z, false);
        break;
      }
      case 'spray': {
        if (this.cooldowns.spray > 0) return;
        this.cooldowns.spray = 1.7;
        const focus = this.held ?? this.hovered;
        let x = focus ? focus.pos.x : this.counterPoint.x;
        let z = focus ? focus.pos.z : this.counterPoint.z;
        if (x < this.grill.bounds.minX || x > this.grill.bounds.maxX) x = 0;
        if (z < this.grill.bounds.minZ || z > this.grill.bounds.maxZ) z = 0;
        x = clamp(x, this.grill.bounds.minX, this.grill.bounds.maxX);
        z = clamp(z, this.grill.bounds.minZ, this.grill.bounds.maxZ);
        const hits = this.grill.sprayAt(x, z);
        this.world.pumpSpray();
        this.audio.spray();
        this.particles.steamBurst(x, 1.05, z, 18, 1.3);
        this.particles.smokePuff(x, 1.15, z, 1.4, 0.2);
        if (hits > 0) this.hud.toast('Flare-up doused', 'good');
        else this.hud.toast('Coals cooled a little', 'neutral');
        break;
      }
      case 'plate': {
        if (!this.held) {
          this.hud.toast('Pick something up to plate it', 'neutral');
          return;
        }
        this.serveItem(this.held);
        break;
      }
      case 'rake': {
        if (this.grill.rake()) {
          this.audio.clink();
          this.hud.toast('Coals raked — hot spot moved', 'neutral');
          this.particles.sparks(this.grill.hot.x, 0.85, this.grill.hot.z, 10, 0.7);
        } else {
          this.hud.toast('Coals still settling', 'neutral');
        }
        break;
      }
    }
  };

  private toggleMute(): void {
    this.audio.init();
    const m = this.audio.toggleMute();
    this.hud.setMuted(m);
    if (this.state === 'paused') this.screens.showPause(m);
  }

  private togglePause(on: boolean): void {
    if (on && this.state === 'playing') {
      this.state = 'paused';
      this.audio.silenceSizzle();
      this.screens.showPause(this.audio.muted);
    } else if (!on && this.state === 'paused') {
      this.state = 'playing';
      this.screens.hide();
      this.last = performance.now();
    }
  }

  private showHowTo(from: 'title' | 'pause'): void {
    this.howToReturn = from;
    this.state = 'howto';
    this.screens.showHowTo(false);
  }

  private startRound = (): void => {
    if (this.state === 'title' && !this.seenHowTo) {
      this.seenHowTo = true;
      try {
        localStorage.setItem(SEEN_KEY, '1');
      } catch {
        /* ignore */
      }
      this.state = 'howto';
      this.howToReturn = 'title';
      this.screens.showHowTo(true);
      return;
    }
    this.audio.init();
    this.clearItems();
    this.board.startRound();
    this.grill.temp = 0.9;
    this.grill.hot.set(0.04, 0, 0.02);
    this.grill.flares = [];
    this.grill.rakeCooldown = 0;
    this.cooldowns = { spray: 0, season: 0, plate: 0 };
    this.roundOver = false;
    this.serveTimer = -1;
    this.dragYaw = 0;
    this.dragPitch = 0;
    this.lookDrag = false;
    this.state = 'playing';
    this.screens.hide();
    this.hud.show(true);
    this.particles.clear();
    if (this.phoneStart && !this.phoneMode) void this.enterPhoneMode();
    this.hud.toast('Three tickets up — more arrive as the shift goes on.', 'neutral');
  };

  private startRoundMobile = (): void => {
    this.phoneStart = true;
    this.startRound();
  };

  /** Fullscreen + landscape where the browser allows it; iOS ignores both. */
  private async enterPhoneMode(): Promise<void> {
    this.phoneMode = true;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch {
      /* element fullscreen is unsupported on iOS Safari */
    }
    try {
      const orientation = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
      await orientation.lock?.('landscape');
    } catch {
      /* orientation lock needs fullscreen and is unsupported on iOS */
    }
    this.resize();
  }

  private quitToTitle = (): void => {
    this.clearItems();
    this.state = 'title';
    this.hud.show(false);
    this.screens.showTitle(this.best);
    this.audio.silenceSizzle();
    this.setupTitleScene();
  };

  private setupTitleScene(): void {
    const show: [FoodId, number, number, number, number][] = [
      ['patty', -0.3, -0.03, 0.54, 0.4],
      ['steak', 0.14, 0.12, 0.42, 0.36],
      ['corn', 0.38, -0.18, 0.4, 0.28],
    ];
    for (const [id, x, z, a, b] of show) {
      const item = new FoodItem(FOODS[id], this.scene);
      item.root.userData.item = item;
      item.setOnGrate(x, z);
      item.cook = [a, b];
      item.update(0.016, this.camera);
      this.items.push(item);
    }
  }

  private clearItems(): void {
    for (const item of this.items) item.dispose(this.scene);
    this.items = [];
    this.held = null;
    this.hovered = null;
    this.hoveredTray = null;
    this.plated = [];
    this.emitTimers = new WeakMap();
    this.warned = new WeakSet();
    this.particles.clear();
  }

  /* ---------------------------------------------------------------- loop */

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.elapsed += dt;
    this.update(dt);
    this.post.render(this.elapsed);
    this.monitorPerf(dt);
  };

  private update(dt: number): void {
    const t = this.elapsed;
    this.world.update(t, dt);
    this.grill.update(dt, t, this.camera);
    this.tray.update(dt, t);

    if (this.state === 'playing') {
      this.updatePlaying(dt);
    } else {
      this.updateIdle(dt);
    }

    for (const item of this.items) item.update(dt, this.camera);
    for (let i = this.plated.length - 1; i >= 0; i--) {
      const p = this.plated[i];
      p.t += dt;
      if (p.t > 1.15) {
        p.item.dispose(this.scene);
        this.items = this.items.filter((it) => it !== p.item);
        this.plated.splice(i, 1);
      }
    }

    this.particles.update(dt);
    this.updateCamera(dt, t);

    const tongsTarget = this.held
      ? this.held.root.position
      : this.hovered
        ? this.hovered.root.position
        : this.counterPoint;
    this.tongs.update(dt, this.camera, tongsTarget, !!this.held, this.state === 'playing');
  }

  private updateIdle(dt: number): void {
    // smoky, appetising title scene
    if (this.state !== 'paused' && this.items.length && Math.random() < dt * 1.6) {
      const item = this.items[Math.floor(Math.random() * this.items.length)];
      this.particles.smokePuff(item.pos.x, item.pos.y + 0.07, item.pos.z, 0.7, 0.6);
    }
    if (this.state !== 'paused') {
      this.grill.temp += (0.82 - this.grill.temp) * dt * 0.2;
      this.grill.rakeCooldown = Math.max(0, this.grill.rakeCooldown - dt);
    }
  }

  private updatePlaying(dt: number): void {
    this.sizzleSum = 0;

    // hover
    if (!this.held) {
      const item = this.raycastItem();
      this.hovered = item;
      this.hoveredTray = item ? null : this.raycastTray();
      this.tray.setHover(this.hoveredTray);
    } else {
      this.hovered = null;
      this.tray.setHover(null);
    }
    for (const item of this.items) item.hovered = item === this.hovered;

    this.grabT = Math.min(1, this.grabT + dt * 4.2);
    if (this.held) {
      this.moveHeldToPointer();
      this.held.heldFloorY = this.heldFloorY;
    }

    // tickets
    const expired = this.board.tick(dt);
    for (const t2 of expired) {
      this.hud.toast(`Ticket lost — ${t2.food.name}`, 'bad');
      this.audio.expire();
    }
    if (this.board.justArrived) {
      const arrived = this.board.tickets[this.board.tickets.length - 1];
      if (arrived) this.hud.toast(`Ticket up — ${arrived.food.name} · ${arrived.label}`, 'neutral');
    }

    // cooking
    for (const item of this.items) {
      if (item.served || item === this.held) continue;
      if (item.surface !== 'grate' || !item.settled) continue;
      const heat = this.grill.heatAt(item.pos.x, item.pos.z);
      const flareRisk = this.grill.flareRiskAt(item.pos.x, item.pos.z);
      const delta = item.cookStep(dt, heat, flareRisk);
      this.sizzleSum += item.def.fat * heat * (item.settled ? 1 : 0.2);
      void delta;

      // smoke / steam / grease
      let timer = this.emitTimers.get(item) ?? 0.4;
      timer -= dt;
      if (timer <= 0) {
        timer = 0.45 + Math.random() * 0.75;
        const warmth = Math.min(1, item.brownness);
        this.particles.smokePuff(item.pos.x, item.pos.y + 0.05, item.pos.z, 0.45 + heat * item.def.fat * 1.3, warmth);
        if (item.brownness > 0.5 && Math.random() < 0.45) {
          this.particles.steamBurst(item.pos.x, item.pos.y + 0.03, item.pos.z, 2, 0.35);
        }
        if (Math.random() < item.def.flareRisk * 0.17 * heat && this.grill.flares.length < 3) {
          this.grill.spawnFlare(item.pos.x, item.pos.z, 0.75 + Math.random() * 0.5);
          this.particles.sparks(item.pos.x, 1.03, item.pos.z, 12, 1);
          this.audio.whoosh();
          this.shake = Math.min(1, this.shake + 0.5);
        }
      }
      this.emitTimers.set(item, timer);

      if (item.maxSide > 0.92 && !this.warned.has(item)) {
        this.warned.add(item);
        this.hud.toast(`${item.def.short} is burning!`, 'bad');
        this.audio.bad();
      }
      if (item.maxSide > 1.0 && Math.random() < dt * 4) {
        this.particles.smokePuff(item.pos.x, item.pos.y + 0.06, item.pos.z, 1.2, 1);
      }
    }

    // audio bed
    this.sizzleClock += dt;
    if (this.sizzleClock > 0.12) {
      this.sizzleClock = 0;
      const crackle = Math.min(1, this.grill.flares.length * 0.5 + this.grill.temp * 0.3);
      this.audio.setSizzle(Math.min(1.1, this.sizzleSum * 0.7), crackle);
    }

    for (const k of ['spray', 'season', 'plate'] as const) {
      this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    }

    if (this.serveTimer > 0) {
      this.serveTimer -= dt;
      if (this.serveTimer <= 0) this.finishRound();
    }

    this.hud.update({
      score: this.board.score,
      combo: this.board.combo,
      temp: this.grill.temp,
      heatLabel: this.grill.heatLabel,
      dial: this.buildDial(),
      tickets: this.board.tickets.filter((t) => t.state === 'open'),
      cooldowns: {
        spray: this.cooldowns.spray / 1.7,
        season: this.cooldowns.season / 1.1,
        plate: 0,
        rake: this.grill.rakeCooldown / 7,
      },
      hint: this.buildHint(),
    });
  }

  private buildDial(): DialInfo | null {
    const item = this.held ?? this.hovered;
    if (!item) return null;
    const ticket = this.board.ticketFor(item.def.id);
    const band = item.def.ideal;
    let hint = 'Flip when the needle is in the band';
    if (item.maxSide >= 0.98) hint = 'Burnt — do not send it out';
    else if (item.unevenness > 0.22) hint = 'Uneven cook — flip earlier next time';
    else if (item.brownness >= band[0] && item.brownness <= band[1]) hint = 'In the band — plate it';
    else if (item.brownness < band[0]) hint = 'Still cold in the middle';
    else hint = 'Past the ideal band';
    return {
      def: item.def,
      brownness: item.brownness,
      label: item.label,
      uneven: item.unevenness > 0.22,
      ticketLabel: ticket ? ticket.label : `${idealStage(item.def)} ideal`,
      hint,
    };
  }

  private buildHint(): string | null {
    if (this.grill.flares.length > 0) return 'Flare-up! Spray water to save the food (1)';
    if (this.held) return 'Tap the grate to set it down · Flip with 3 or right-click';
    if (!this.items.some((i) => !i.served)) return 'Grab a raw ingredient from the prep board on the left';
    const ready = this.items.find((i) => i.surface === 'grate' && i.brownness >= i.def.ideal[0] && i.maxSide < 0.98);
    if (ready) return `That ${ready.def.short.toLowerCase()} looks close — serve it on the plate`;
    return null;
  }

  /* -------------------------------------------------------------- camera */

  private updateCamera(dt: number, t: number): void {
    const yawGoal = this.state === 'playing' ? this.dragYaw : Math.sin(t * 0.13) * 0.07;
    const pitchGoal = this.state === 'playing' ? this.dragPitch : Math.sin(t * 0.09) * 0.02;
    this.yaw += (yawGoal - this.yaw) * Math.min(1, dt * 6);
    this.pitch += (pitchGoal - this.pitch) * Math.min(1, dt * 6);

    const look = this.lookAt;
    const off = this.basePos.clone().sub(look).applyAxisAngle(UP, this.yaw);
    this.camera.position.copy(look).add(off);
    this.camera.position.y += this.pitch * 1.05;
    if (this.shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.016;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.012;
      this.shake = Math.max(0, this.shake - dt * 2.4);
    }
    this.camera.lookAt(look.x + this.yaw * 0.95, look.y + this.pitch * 0.7, look.z);
    this.camera.updateMatrixWorld();
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.portrait = w / h < 0.9;
    this.dprCap = this.quality === 'high' ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.5);
    this.renderer.setPixelRatio(this.dprCap);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = this.portrait ? 71 : 56;
    this.camera.updateProjectionMatrix();

    if (this.portrait) {
      this.basePos.set(0, 2.62, 3.95);
      this.lookAt.set(0, 0.96, 0.06);
    } else {
      this.basePos.set(0, 1.98, 2.42);
      this.lookAt.set(0, 1.02, 0.02);
    }
    this.post.setSize(w, h, this.renderer.getPixelRatio());
    this.camera.updateMatrixWorld();
    this.sampleCounter();
  }

  private monitorPerf(dt: number): void {
    this.frameAcc += dt;
    this.frameCount++;
    if (this.frameAcc < 2) return;
    this.fps = this.frameCount / this.frameAcc;
    this.frameAcc = 0;
    this.frameCount = 0;
    if (this.degraded) return;
    if (this.fps < 44 && this.dprCap > 1) {
      this.dprCap = Math.max(1, this.dprCap - 0.25);
      this.renderer.setPixelRatio(this.dprCap);
      this.post.setSize(window.innerWidth, window.innerHeight, this.dprCap);
    } else if (this.fps < 34) {
      this.degraded = true;
      this.post.setQuality('low');
      this.particles.budget = 0.55;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    }
  }
}
