/**
 * The charcoal grill: cast-iron body, steel grate, glowing coal bed with a
 * movable hot spot, heat field, flare-ups, spray suppression and heat shimmer.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { castIronMaps, flameTexture, hazeTexture, steelMaps } from './textures';

export interface Flare {
  x: number;
  z: number;
  life: number;
  max: number;
  radius: number;
  power: number;
}

export interface GrillBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const GRATE_Y = 1.004;

export class Grill {
  readonly group = new THREE.Group();
  readonly bounds: GrillBounds = { minX: -0.6, maxX: 0.6, minZ: -0.3, maxZ: 0.3 };
  readonly grateY = GRATE_Y;
  readonly coalLight: THREE.PointLight;
  readonly coalFill: THREE.PointLight;

  temp = 0.88;
  hot = new THREE.Vector3(0.04, 0, 0.02);
  flares: Flare[] = [];
  rakeCooldown = 0;

  private hotTarget = new THREE.Vector3(0.04, 0, 0.02);
  private rakeT = 1;
  private coals: THREE.InstancedMesh;
  private coalBase: Float32Array;
  private flames: THREE.Sprite[] = [];
  private shimmer: THREE.Mesh;
  private shimmerMat: THREE.ShaderMaterial;
  private glowPlane: THREE.Mesh;
  private glowMat: THREE.MeshBasicMaterial;
  private time = 0;
  private flareLight: THREE.PointLight;
  private coalMat: THREE.MeshBasicMaterial;
  private ashMotes: THREE.Points;

  constructor(scene: THREE.Scene) {
    const iron = castIronMaps();
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x8b8781,
      map: iron.map,
      roughnessMap: iron.roughnessMap,
      bumpMap: iron.bumpMap,
      bumpScale: 0.012,
      roughness: 0.62,
      metalness: 0.72,
      envMapIntensity: 0.65,
    });
    const steel = steelMaps();
    const grateMat = new THREE.MeshStandardMaterial({
      color: 0x9fa7ad,
      map: steel.map,
      roughnessMap: steel.roughnessMap,
      metalnessMap: steel.metalnessMap,
      bumpMap: steel.bumpMap,
      bumpScale: 0.006,
      roughness: 0.36,
      metalness: 0.9,
      envMapIntensity: 1.2,
    });

    /* ------------------------------------------- firebox (open basin) */
    const basinFloor = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.05, 0.86, 3, 0.02), ironMat);
    basinFloor.position.y = 0.66;
    basinFloor.castShadow = true;
    basinFloor.receiveShadow = true;
    this.group.add(basinFloor);

    const wallFB = new THREE.BoxGeometry(1.52, 0.34, 0.05);
    const wallLR = new THREE.BoxGeometry(0.05, 0.34, 0.82);
    for (const sz of [-1, 1]) {
      const wall = new THREE.Mesh(wallFB, ironMat);
      wall.position.set(0, 0.835, sz * 0.435);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
    }
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(wallLR, ironMat);
      wall.position.set(sx * 0.735, 0.835, 0);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
    }

    // rim frame — deliberately open so the coals read from above
    const rimFB = new RoundedBoxGeometry(1.64, 0.07, 0.12, 3, 0.025);
    const rimLR = new RoundedBoxGeometry(0.12, 0.07, 0.96, 3, 0.025);
    for (const sz of [-1, 1]) {
      const rim = new THREE.Mesh(rimFB, ironMat);
      rim.position.set(0, 0.99, sz * 0.425);
      rim.castShadow = true;
      rim.receiveShadow = true;
      this.group.add(rim);
    }
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(rimLR, ironMat);
      rim.position.set(sx * 0.76, 0.99, 0);
      rim.castShadow = true;
      rim.receiveShadow = true;
      this.group.add(rim);
    }

    // air vents on the front wall
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    for (let i = 0; i < 5; i++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.02), ventMat);
      vent.position.set(-0.56 + i * 0.28, 0.8, 0.468);
      this.group.add(vent);
    }

    // legs + lower shelf
    const legMat = new THREE.MeshStandardMaterial({
      color: 0x2c2b2c,
      metalness: 0.85,
      roughness: 0.4,
      envMapIntensity: 0.8,
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.72, 10), legMat);
        leg.position.set(sx * 0.62, 0.35, sz * 0.32);
        leg.rotation.z = sx * 0.06;
        leg.rotation.x = sz * 0.05;
        leg.castShadow = true;
        this.group.add(leg);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), legMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx * 0.66, 0.055, sz * 0.34);
        this.group.add(wheel);
      }
    }
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.028, 0.56), ironMat);
    shelf.position.y = 0.19;
    shelf.castShadow = true;
    this.group.add(shelf);

    // wooden side handles
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x6b4326, roughness: 0.68, metalness: 0.02 });
    for (const sx of [-1, 1]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.14), ironMat);
      bracket.position.set(sx * 0.79, 0.9, 0);
      this.group.add(bracket);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 10), handleMat);
      handle.position.set(sx * 0.85, 0.9, 0);
      handle.castShadow = true;
      this.group.add(handle);
    }

    // ash pan
    const pan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.19, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: 0x1d1b1a, roughness: 0.95, metalness: 0.2 }),
    );
    pan.position.set(0, 0.24, 0.05);
    this.group.add(pan);

    /* ---------------------------------------------------------- coals */
    const coalGeo = new THREE.IcosahedronGeometry(1, 0);
    this.coalMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const count = 130;
    this.coals = new THREE.InstancedMesh(coalGeo, this.coalMat, count);
    this.coals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coalBase = new Float32Array(count * 3);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = Math.pow(Math.random(), 0.6);
      const x = Math.cos(a) * rad * 0.72;
      const z = Math.sin(a) * rad * 0.4;
      this.coalBase[i * 3] = x;
      this.coalBase[i * 3 + 1] = 0.705 + Math.random() * 0.04;
      this.coalBase[i * 3 + 2] = z;
      dummy.position.set(x, this.coalBase[i * 3 + 1], z);
      const s = 0.021 + Math.random() * 0.03;
      dummy.scale.set(s, s * (0.6 + Math.random() * 0.5), s);
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      dummy.updateMatrix();
      this.coals.setMatrixAt(i, dummy.matrix);

      const heat = 1 - rad * 0.65;
      const glow = 0.4 + heat * 0.6 + Math.random() * 0.16;
      color.setRGB(glow, glow * 0.24, glow * 0.055);
      this.coals.setColorAt(i, color);
    }
    this.coals.instanceColor!.needsUpdate = true;
    this.group.add(this.coals);

    // collective glow under the grate
    const flameTex = flameTexture();
    this.glowMat = new THREE.MeshBasicMaterial({
      map: flameTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xff4a08,
      opacity: 0.15,
    });
    this.glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.72), this.glowMat);
    this.glowPlane.rotation.x = -Math.PI / 2;
    this.glowPlane.position.y = 0.755;
    this.glowPlane.renderOrder = 2;
    this.group.add(this.glowPlane);

    this.coalLight = new THREE.PointLight(0xff7429, 5.5, 5.5, 2);
    this.coalLight.position.set(0, 0.9, 0);
    this.group.add(this.coalLight);
    this.coalFill = new THREE.PointLight(0xff5a1c, 2.0, 4.5, 2);
    this.coalFill.position.set(0, 1.35, 0.25);
    this.group.add(this.coalFill);

    /* ---------------------------------------------------------- grate */
    const barGeo = new THREE.BoxGeometry(0.012, 0.014, 0.68);
    for (let i = 0; i < 17; i++) {
      const bar = new THREE.Mesh(barGeo, grateMat);
      bar.position.set(-0.576 + i * 0.072, GRATE_Y, 0);
      bar.castShadow = true;
      bar.receiveShadow = true;
      this.group.add(bar);
    }
    const crossGeo = new THREE.BoxGeometry(1.24, 0.011, 0.016);
    for (const z of [-0.27, 0, 0.27]) {
      const cross = new THREE.Mesh(crossGeo, grateMat);
      cross.position.set(0, GRATE_Y - 0.012, z);
      cross.castShadow = true;
      this.group.add(cross);
    }
    // grate frame
    const frameGeo = new THREE.BoxGeometry(1.24, 0.022, 0.024);
    for (const z of [-0.34, 0.34]) {
      const frame = new THREE.Mesh(frameGeo, grateMat);
      frame.position.set(0, GRATE_Y - 0.004, z);
      frame.castShadow = true;
      this.group.add(frame);
    }

    /* -------------------------------------------------------- flames */
    const flameMat = new THREE.SpriteMaterial({
      map: flameTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xffa548,
      opacity: 0.9,
    });
    for (let i = 0; i < 12; i++) {
      const sprite = new THREE.Sprite(flameMat.clone());
      sprite.visible = false;
      sprite.renderOrder = 3;
      this.group.add(sprite);
      this.flames.push(sprite);
    }
    this.flareLight = new THREE.PointLight(0xff7a20, 0, 4, 2);
    this.flareLight.position.set(0, 1.15, 0);
    this.group.add(this.flareLight);

    /* ------------------------------------------------------- shimmer */
    const haze = hazeTexture();
    this.shimmerMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMap: { value: haze },
        uTime: { value: 0 },
        uHeat: { value: 0.4 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uHeat;
        varying vec2 vUv;
        void main() {
          vec2 uv = vUv;
          uv.y -= uTime * 0.12;
          uv.x += sin(uv.y * 22.0 + uTime * 2.2) * 0.012;
          float a = texture2D(uMap, uv).a;
          float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
          edge *= smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
          gl_FragColor = vec4(vec3(0.85, 0.8, 0.75), a * edge * uHeat * 0.55);
        }
      `,
    });
    this.shimmer = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.62), this.shimmerMat);
    this.shimmer.position.set(0, 1.3, -0.02);
    this.shimmer.renderOrder = 4;
    this.group.add(this.shimmer);

    /* ---------------------------------------------------------- ash */
    const ashGeo = new THREE.BufferGeometry();
    const ashPos = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
      ashPos[i * 3] = (Math.random() - 0.5) * 1.2;
      ashPos[i * 3 + 1] = 0.77 + Math.random() * 0.5;
      ashPos[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    }
    ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
    this.ashMotes = new THREE.Points(
      ashGeo,
      new THREE.PointsMaterial({
        color: 0xffa24a,
        size: 0.012,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.ashMotes.frustumCulled = false;
    this.group.add(this.ashMotes);

    scene.add(this.group);
  }

  /** Local heat at a grate position, 0..~1.8 */
  heatAt(x: number, z: number): number {
    const dx = (x - this.hot.x) / 0.66;
    const dz = (z - this.hot.z) / 0.42;
    const d = Math.min(1.7, Math.hypot(dx, dz));
    const h = 0.44 + 0.56 * Math.max(0, 1 - Math.pow(d, 1.35));
    let boost = 0;
    for (const f of this.flares) {
      if (f.life <= 0) continue;
      const fd = Math.hypot(x - f.x, z - f.z);
      if (fd < f.radius) boost += f.power * (1 - fd / f.radius);
    }
    return Math.min(1.75, h * this.temp + boost * 0.45);
  }

  flareRiskAt(x: number, z: number): number {
    let risk = 0;
    for (const f of this.flares) {
      if (f.life <= 0) continue;
      const fd = Math.hypot(x - f.x, z - f.z);
      if (fd < f.radius * 1.3) risk = Math.max(risk, 1 - fd / (f.radius * 1.3));
    }
    return risk;
  }

  spawnFlare(x: number, z: number, power = 1): void {
    const existing = this.flares.find((f) => Math.hypot(f.x - x, f.z - z) < 0.16);
    if (existing) {
      existing.life = Math.min(existing.max, existing.life + 1.2);
      existing.power = Math.min(1.6, existing.power + 0.3);
      return;
    }
    const radius = 0.16 + Math.random() * 0.06;
    this.flares.push({
      x: THREE.MathUtils.clamp(x, this.bounds.minX, this.bounds.maxX),
      z: THREE.MathUtils.clamp(z, this.bounds.minZ, this.bounds.maxZ),
      life: 2.4 + Math.random() * 1.6,
      max: 4,
      radius,
      power,
    });
    if (this.flares.length > 4) this.flares.shift();
  }

  /** water spray at a grate point — suppresses flares, cools the bed */
  sprayAt(x: number, z: number): number {
    let hit = 0;
    for (const f of this.flares) {
      const d = Math.hypot(f.x - x, f.z - z);
      if (d < 0.45) {
        f.life = Math.min(f.life, 0.3);
        f.power *= 0.35;
        hit++;
      }
    }
    this.temp = Math.max(0.42, this.temp - 0.035);
    return hit;
  }

  /** shove the coals around: moves the hot spot, 7s cooldown */
  rake(): boolean {
    if (this.rakeCooldown > 0) return false;
    this.rakeCooldown = 7;
    this.rakeT = 0;
    this.hotTarget.set(
      THREE.MathUtils.lerp(this.bounds.minX * 0.65, this.bounds.maxX * 0.65, Math.random()),
      0,
      THREE.MathUtils.lerp(this.bounds.minZ * 0.5, this.bounds.maxZ * 0.5, Math.random()),
    );
    return true;
  }

  update(dt: number, t: number, camera: THREE.Camera): void {
    this.time = t;
    this.rakeCooldown = Math.max(0, this.rakeCooldown - dt);

    // hot spot eases to its target with the rake anxiety
    if (this.rakeT < 1) {
      this.rakeT = Math.min(1, this.rakeT + dt / 1.1);
      const e = 1 - Math.pow(1 - this.rakeT, 3);
      this.hot.lerpVectors(this.hot, this.hotTarget, Math.min(1, dt * 8));
      void e;
    } else {
      this.hot.lerp(this.hotTarget, Math.min(1, dt * 1.4));
    }

    // coals shimmer and jitter when raked
    const n = this.coals.count;
    const dummy = new THREE.Object3D();
    const jitter = this.rakeT < 1 ? (1 - this.rakeT) * 0.022 : 0;
    for (let i = 0; i < n; i++) {
      const bx = this.coalBase[i * 3];
      const by = this.coalBase[i * 3 + 1];
      const bz = this.coalBase[i * 3 + 2];
      dummy.position.set(
        bx + Math.sin(t * 0.9 + i) * 0.002 + (Math.random() - 0.5) * jitter,
        by + Math.sin(t * 1.4 + i * 0.7) * 0.002,
        bz + Math.cos(t * 1.1 + i) * 0.002 + (Math.random() - 0.5) * jitter,
      );
      dummy.rotation.set(t * 0.05 + i, t * 0.04 + i * 0.4, 0);
      const s = 0.022 + ((i * 37) % 17) * 0.0016;
      dummy.scale.set(s, s * 0.8, s);
      dummy.updateMatrix();
      this.coals.setMatrixAt(i, dummy.matrix);
    }
    this.coals.instanceMatrix.needsUpdate = true;

    const flick = 0.86 + Math.sin(t * 8.3) * 0.06 + Math.sin(t * 17.1 + 1.2) * 0.04;
    this.coalMat.color.setRGB(flick, flick * 0.97, flick * 0.95);
    this.coalLight.position.set(this.hot.x, 0.86, this.hot.z);
    this.coalLight.intensity = (2.2 + this.temp * 2.4) * flick;
    this.coalFill.position.set(this.hot.x * 0.5, 1.95, this.hot.z + 0.72);
    this.coalFill.intensity = (0.34 + this.temp * 0.34) * flick;
    this.glowMat.opacity = 0.08 + this.temp * 0.14 * flick;
    this.glowPlane.position.x = this.hot.x * 0.4;

    // flares
    let flareTotal = 0;
    let lit = 0;
    for (let i = 0; i < this.flares.length; i++) {
      const f = this.flares[i];
      f.life -= dt;
      if (f.life <= 0) continue;
      flareTotal += f.power;
      const k = Math.min(1, f.life / 0.8);
      for (let s = 0; s < 3; s++) {
        const sprite = this.flames[lit++];
        if (!sprite) break;
        const phase = t * (5 + s) + i * 2 + s * 1.7;
        sprite.visible = true;
        sprite.position.set(
          f.x + Math.sin(phase) * 0.04,
          1.03 + 0.1 + (s / 3) * 0.16 + Math.sin(phase * 1.7) * 0.03,
          f.z + Math.cos(phase * 0.8) * 0.04,
        );
        const sc = (0.2 + s * 0.055) * f.power * (0.85 + Math.sin(phase * 2.3) * 0.18);
        sprite.scale.set(sc, sc * (1.5 + s * 0.2), 1);
        const mat = sprite.material as THREE.SpriteMaterial;
        mat.opacity = (0.75 - s * 0.17) * k;
        mat.color.setRGB(1, 0.62 + s * 0.06, 0.24);
      }
    }
    for (let i = lit; i < this.flames.length; i++) this.flames[i].visible = false;

    this.flares = this.flares.filter((f) => f.life > 0);
    this.flareLight.intensity = flareTotal * 6;
    const firstFlare = this.flares[0];
    if (firstFlare) {
      this.flareLight.position.set(firstFlare.x, 1.15, firstFlare.z);
      this.shimmer.position.x = firstFlare.x * 0.6;
    }

    // heat haze billboard in front of the grate
    this.shimmer.quaternion.copy(camera.quaternion);
    this.shimmerMat.uniforms.uTime.value = t;
    this.shimmerMat.uniforms.uHeat.value = 0.28 + this.temp * 0.5 + flareTotal * 0.3;
    this.shimmer.position.y = 1.28 + Math.sin(t * 0.8) * 0.02;

    // ash motes drift up
    const attr = this.ashMotes.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < 90; i++) {
      arr[i * 3 + 1] += dt * (0.05 + (i % 7) * 0.008);
      arr[i * 3] += Math.sin(t * 0.6 + i) * dt * 0.01;
      if (arr[i * 3 + 1] > 1.45) arr[i * 3 + 1] = 0.74;
    }
    attr.needsUpdate = true;
    (this.ashMotes.material as THREE.PointsMaterial).opacity = 0.35 + this.temp * 0.28;

    // rain-cooling back toward the ambient target
    this.temp += (0.88 - this.temp) * dt * 0.02;
    this.temp = THREE.MathUtils.clamp(this.temp, 0.4, 1.05);
  }

  get heatLabel(): string {
    if (this.temp > 0.95) return 'ROARING';
    if (this.temp > 0.78) return 'HOT';
    if (this.temp > 0.6) return 'STEADY';
    return 'LOW';
  }

  get time_(): number {
    return this.time;
  }
}
