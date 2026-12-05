/**
 * A single piece of food: independent per-side doneness, physics-lite settling,
 * flipping, shrinking/curling visuals, hovering highlight and contact shadow.
 */
import * as THREE from 'three';
import { FOODS, stageLabel, type FoodDef } from './foods';
import { buildFoodVisual, type FoodVisual } from './foodMesh';

export type ItemSurface = 'held' | 'grate' | 'tray' | 'plate' | 'air';

let shadowTexture: THREE.CanvasTexture | null = null;
function getShadowTexture(): THREE.CanvasTexture {
  if (!shadowTexture) {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.8)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    shadowTexture = new THREE.CanvasTexture(c);
    shadowTexture.colorSpace = THREE.SRGBColorSpace;
  }
  return shadowTexture;
}

export const FLOOR_FOR = (surface: ItemSurface, def: FoodDef): number => {
  // height of the top of the supporting surface
  if (surface === 'grate') return 1.004;
  if (surface === 'tray') return 0.968;
  if (surface === 'plate') return 0.985;
  return 0.02 + def.h * 0.5;
};

export class FoodItem {
  readonly def: FoodDef;
  readonly visual: FoodVisual;
  readonly root: THREE.Group;
  readonly shadow: THREE.Mesh;

  /** brownness for each logical face; 0 is the face that starts pointing up */
  cook: [number, number] = [0, 0];
  /** which logical face points up */
  upSide: 0 | 1 = 0;

  surface: ItemSurface = 'air';
  /** height of the surface under a held item, so it hovers correctly */
  heldFloorY = 1.004;
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  /** height above the supporting surface while airborne */
  height = 0.0;
  settled = true;
  flipT = -1;
  flipFrom = 0;
  flipTo = 0;
  flipSwapped = false;
  downSide = 0;
  seasoned = 0;
  hovered = false;
  alive = true;
  /** seconds since it hit the grate, used for sizzle ramping */
  onGrateFor = 0;
  wobble = Math.random() * Math.PI * 2;
  quality = 0;
  served = false;

  constructor(def: FoodDef, scene: THREE.Scene) {
    this.def = def;
    this.visual = buildFoodVisual(def);
    this.root = this.visual.root;
    this.root.position.copy(this.pos);

    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(def.w * 2.0, def.d * 2.0),
      new THREE.MeshBasicMaterial({
        map: getShadowTexture(),
        transparent: true,
        depthWrite: false,
        color: 0x000000,
        opacity: 0.5,
      }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 1.001;
    this.shadow.renderOrder = 1;

    // generous invisible hit volume so tongs never miss thin or ring-shaped food
    const pick = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.06, Math.max(def.w, def.d) * 0.66), 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    pick.position.y = def.h * 0.15;
    this.root.add(pick);

    scene.add(this.root);
    scene.add(this.shadow);
  }

  get brownnessA(): number {
    return this.cook[0];
  }
  get brownnessB(): number {
    return this.cook[1];
  }
  get brownness(): number {
    return (this.cook[0] + this.cook[1]) / 2;
  }
  get maxSide(): number {
    return Math.max(this.cook[0], this.cook[1]);
  }
  get label(): string {
    return stageLabel(this.brownness);
  }
  get burnt(): boolean {
    return this.maxSide >= 1.0;
  }
  get sideUp(): number {
    return this.cook[this.upSide];
  }
  get sideDown(): number {
    return this.cook[1 - this.upSide];
  }
  get unevenness(): number {
    return Math.abs(this.cook[0] - this.cook[1]);
  }

  setOnGrate(x: number, z: number): void {
    this.surface = 'grate';
    this.pos.set(x, FLOOR_FOR('grate', this.def) + this.def.h * 0.5, z);
    this.height = 0;
    this.settled = true;
    this.onGrateFor = 0;
  }

  setOnPlate(x: number, z: number): void {
    this.surface = 'plate';
    this.pos.set(x, FLOOR_FOR('plate', this.def) + this.def.h * 0.5, z);
    this.height = 0;
    this.settled = true;
  }

  pickUp(): void {
    this.surface = 'held';
    this.settled = true;
    this.height = 0;
    this.vel.set(0, 0, 0);
  }

  /** begin a flip — only valid when resting on the grate */
  startFlip(): boolean {
    if (this.flipT >= 0) return false;
    this.flipT = 0;
    this.flipSwapped = false;
    this.flipFrom = this.root.rotation.z;
    this.flipTo = this.flipFrom + Math.PI;
    return true;
  }

  /** drop from a world position; surface decides the floor height */
  drop(x: number, z: number, surface: ItemSurface, toss = 0.9): void {
    const floor = FLOOR_FOR(surface, this.def) + this.def.h * 0.5;
    this.height = Math.max(0.02, this.pos.y - floor);
    this.surface = surface;
    this.pos.x = x;
    this.pos.z = z;
    this.vel.y = toss;
    this.settled = false;
  }

  cookStep(dt: number, heat: number, flareBoost: number): number {
    if (this.surface !== 'grate' || !this.settled) return 0;
    this.onGrateFor += dt;
    const down = 1 - this.upSide;
    const rate = this.def.cookRate * heat * (1 + flareBoost * 0.9);
    const before = this.cook[down];
    this.cook[down] = Math.min(1.34, this.cook[down] + rate * dt);
    return this.cook[down] - before;
  }

  addSeasoning(): boolean {
    if (this.seasoned >= 1) return false;
    this.seasoned = Math.min(1, this.seasoned + 1);
    this.visual.state.uSeason.value = this.seasoned;
    return true;
  }

  update(dt: number, camera: THREE.Camera): void {
    // --- flip animation (rotates about local Z, i.e. length-wise)
    if (this.flipT >= 0) {
      this.flipT += dt / 0.38;
      const t = Math.min(1, this.flipT);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.root.rotation.z = this.flipFrom + (this.flipTo - this.flipFrom) * e;
      if (!this.flipSwapped && t > 0.5) {
        this.flipSwapped = true;
        this.upSide = (1 - this.upSide) as 0 | 1;
        this.onGrateFor = 0;
      }
      if (t >= 1) {
        this.flipT = -1;
        this.root.rotation.z = this.flipTo % (Math.PI * 2);
        this.flipFrom = this.root.rotation.z;
        this.flipTo = this.flipFrom;
      }
    }

    // --- settle physics
    const supportY = this.surface === 'held' ? this.heldFloorY : FLOOR_FOR(this.surface, this.def);
    const floorY = supportY + this.def.h * 0.5 * this.root.scale.y;
    if (this.surface === 'held') {
      this.height += (0 - this.height) * Math.min(1, dt * 18);
      this.pos.y += (supportY + this.def.h * 0.5 + 0.075 - this.pos.y) * Math.min(1, dt * 16);
    } else if (!this.settled) {
      this.vel.y -= 9.8 * dt;
      this.height += this.vel.y * dt;
      if (this.height <= 0) {
        this.height = 0;
        if (Math.abs(this.vel.y) > 0.55) {
          this.vel.y = -this.vel.y * 0.26;
          this.wobble += 0.9;
        } else {
          this.vel.y = 0;
          this.settled = true;
          this.root.rotation.z = this.flipTo;
        }
      }
      this.pos.y = floorY + this.height;
    } else {
      this.pos.y += (floorY - this.pos.y) * Math.min(1, dt * 20);
    }

    // subtle life: items on the grate shiver from the heat
    this.wobble += dt * (this.surface === 'grate' ? 5.5 : 2);
    const jitter = this.surface === 'grate' ? 0.0012 : 0.0004;
    this.root.position.set(
      this.pos.x + Math.sin(this.wobble) * jitter,
      this.pos.y,
      this.pos.z + Math.cos(this.wobble * 0.9) * jitter,
    );

    // --- visuals
    this.visual.setCook(this.cook[0], this.cook[1], this.brownness);
    this.visual.setHighlight(this.hovered);

    // contact shadow follows the item
    const floor = this.surface === 'held' ? this.heldFloorY : FLOOR_FOR(this.surface, this.def);
    this.shadow.position.set(this.pos.x, floor + 0.0025, this.pos.z);
    const lift = Math.max(0, this.pos.y - floor - this.def.h * 0.5);
    const sc = 1 + lift * 1.6;
    this.shadow.scale.set(sc, sc, sc);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.5 * Math.max(0.08, 1 - lift * 3.2);

    this.shadow.visible = this.surface !== 'held';
    void camera;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    scene.remove(this.shadow);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    for (const m of this.visual.mats) m.dispose();
    (this.shadow.geometry as THREE.BufferGeometry).dispose();
    (this.shadow.material as THREE.Material).dispose();
    this.alive = false;
  }
}

/** helper used by the tray and order icons */
export function foodById(id: keyof typeof FOODS): FoodDef {
  return FOODS[id];
}
