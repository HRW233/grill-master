/**
 * Particle systems: smoke/steam puffs (additive point sprites), sparks, and
 * seasoning flakes. CPU-updated pools of fixed size — no allocation per frame.
 */
import * as THREE from 'three';
import { rng, smokeTexture, sparkTexture } from '../scene/textures';

export type ParticleKind = 'smoke' | 'steam' | 'spark' | 'flake' | 'pepper';

interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  grow: number;
  gravity: number;
  drag: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
}

function makePool(count: number, additive: boolean, texture: THREE.Texture, baseSize: number): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setDrawRange(0, 0);
  const mat = new THREE.PointsMaterial({
    size: baseSize,
    map: texture,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    sizeAttenuation: true,
    opacity: additive ? 0.85 : 0.9,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

export class Particles {
  private smokePts: THREE.Points;
  private sparkPts: THREE.Points;
  private flakePts: THREE.Points;
  private smoke: P[] = [];
  private sparkPool: P[] = [];
  private flakes: P[] = [];
  private smokePos: Float32Array;
  private smokeCol: Float32Array;
  private sparkPos: Float32Array;
  private sparkCol: Float32Array;
  private flakePos: Float32Array;
  private flakeCol: Float32Array;
  private rand = rng(1234);
  budget = 1;

  constructor(scene: THREE.Scene) {
    const smokeTex = smokeTexture();
    const sparkTex = sparkTexture();
    this.smokePts = makePool(280, true, smokeTex, 0.4);
    this.sparkPts = makePool(150, true, sparkTex, 0.09);
    this.flakePts = makePool(140, false, sparkTex, 0.028);
    scene.add(this.smokePts, this.sparkPts, this.flakePts);

    this.smokePos = this.smokePts.geometry.attributes.position.array as Float32Array;
    this.smokeCol = this.smokePts.geometry.attributes.color.array as Float32Array;
    this.sparkPos = this.sparkPts.geometry.attributes.position.array as Float32Array;
    this.sparkCol = this.sparkPts.geometry.attributes.color.array as Float32Array;
    this.flakePos = this.flakePts.geometry.attributes.position.array as Float32Array;
    this.flakeCol = this.flakePts.geometry.attributes.color.array as Float32Array;
  }

  private spawn(
    pool: P[],
    cap: number,
    x: number,
    y: number,
    z: number,
    opts: Partial<P> & { color: [number, number, number] },
  ): void {
    if (pool.length >= cap) return;
    const r = this.rand;
    const { color, ...rest } = opts;
    pool.push({
      x,
      y,
      z,
      vx: (r() - 0.5) * 0.2,
      vy: 0.3 + r() * 0.3,
      vz: (r() - 0.5) * 0.2,
      life: 1,
      maxLife: 1.4 + r() * 1.2,
      size: 1,
      grow: 0.8,
      gravity: 0,
      drag: 0.6,
      r: color[0],
      g: color[1],
      b: color[2],
      alpha: 0.4,
      ...rest,
    });
  }

  smokePuff(x: number, y: number, z: number, intensity = 1, warm = 0.5): void {
    const n = Math.max(1, Math.round(2 * intensity * this.budget));
    for (let i = 0; i < n; i++) {
      const r = this.rand;
      this.spawn(this.smoke, Math.round(280 * this.budget), x + (r() - 0.5) * 0.15, y, z + (r() - 0.5) * 0.15, {
        color: [0.34 + warm * 0.1, 0.31 + warm * 0.06, 0.3],
        vx: (r() - 0.5) * 0.12,
        vy: 0.22 + r() * 0.24,
        vz: (r() - 0.5) * 0.12,
        maxLife: 2.0 + r() * 1.6,
        alpha: 0.16 + r() * 0.12,
        size: 0.3 + r() * 0.2,
        grow: 0.9 + r() * 0.7,
      });
    }
  }

  steamBurst(x: number, y: number, z: number, amount = 8, power = 1): void {
    const n = Math.max(1, Math.round(amount * this.budget));
    for (let i = 0; i < n; i++) {
      const r = this.rand;
      this.spawn(this.smoke, 280, x + (r() - 0.5) * 0.1, y + 0.02, z + (r() - 0.5) * 0.1, {
        color: [0.62, 0.66, 0.72],
        vx: (r() - 0.5) * 0.22 * power,
        vy: 0.5 + r() * 0.6 * power,
        vz: (r() - 0.5) * 0.22 * power,
        maxLife: 0.9 + r() * 0.9,
        alpha: 0.22 + r() * 0.16,
        size: 0.18 + r() * 0.16,
        grow: 0.9 + r() * 0.8,
        drag: 1.2,
      });
    }
  }

  sparks(x: number, y: number, z: number, amount = 10, power = 1): void {
    const n = Math.max(1, Math.round(amount * this.budget));
    for (let i = 0; i < n; i++) {
      const r = this.rand;
      this.spawn(this.sparkPool, Math.round(150 * this.budget), x + (r() - 0.5) * 0.18, y, z + (r() - 0.5) * 0.18, {
        color: [1, 0.55 + r() * 0.3, 0.18],
        vx: (r() - 0.5) * 1.3 * power,
        vy: 0.8 + r() * 1.7 * power,
        vz: (r() - 0.5) * 1.3 * power,
        maxLife: 0.5 + r() * 0.8,
        size: 0.02 + r() * 0.03,
        gravity: 2.6,
        drag: 0.5,
        alpha: 1,
      });
    }
  }

  seasoning(x: number, y: number, z: number, pepper = false): void {
    const n = Math.max(3, Math.round(16 * this.budget));
    for (let i = 0; i < n; i++) {
      const r = this.rand;
      this.spawn(this.flakes, 140, x + (r() - 0.5) * 0.09, y + 0.09, z + (r() - 0.5) * 0.09, {
        color: pepper ? [0.16, 0.1, 0.07] : [0.98, 0.96, 0.9],
        vx: (r() - 0.5) * 0.3,
        vy: 0.1 + r() * 0.25,
        vz: (r() - 0.5) * 0.3,
        maxLife: 0.7 + r() * 0.6,
        size: 0.012 + r() * 0.016,
        gravity: 2.2,
        drag: 1.4,
        alpha: 1,
      });
    }
  }

  private step(pool: P[], geoPos: Float32Array, geoCol: Float32Array, points: THREE.Points, dt: number): void {
    let n = 0;
    for (let i = pool.length - 1; i >= 0; i--) {
      const p = pool[i];
      p.life -= dt / p.maxLife;
      if (p.life <= 0) {
        pool.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      const d = 1 - p.drag * dt;
      p.vx *= d;
      p.vz *= d;
      p.vy *= p.gravity > 0 ? 1 : d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const t = Math.max(0, p.life);
      geoPos[n * 3] = p.x;
      geoPos[n * 3 + 1] = p.y;
      geoPos[n * 3 + 2] = p.z;
      // additive particles fade to black; normal-blended flakes keep alpha 1
      const fade = p.gravity > 0 || points === this.flakePts ? Math.min(1, t * 3) : t;
      geoCol[n * 3] = p.r * fade * p.alpha;
      geoCol[n * 3 + 1] = p.g * fade * p.alpha;
      geoCol[n * 3 + 2] = p.b * fade * p.alpha;
      n++;
    }
    geoPos.fill(0, n * 3);
    geoCol.fill(0, n * 3);
    points.geometry.setDrawRange(0, n);
    points.geometry.attributes.position.needsUpdate = true;
    points.geometry.attributes.color.needsUpdate = true;
  }

  update(dt: number): void {
    this.step(this.smoke, this.smokePos, this.smokeCol, this.smokePts, dt);
    this.step(this.sparkPool, this.sparkPos, this.sparkCol, this.sparkPts, dt);
    this.step(this.flakes, this.flakePos, this.flakeCol, this.flakePts, dt);
  }

  clear(): void {
    this.smoke.length = 0;
    this.sparkPool.length = 0;
    this.flakes.length = 0;
    this.smokePts.geometry.setDrawRange(0, 0);
    this.sparkPts.geometry.setDrawRange(0, 0);
    this.flakePts.geometry.setDrawRange(0, 0);
  }
}
