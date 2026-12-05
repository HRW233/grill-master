/**
 * Procedural food geometry + a cooking shader injected into MeshStandardMaterial.
 *
 * The shader does the heavy lifting that makes food read as "cooking":
 *  - browns gradually with an uneven, noisy mottling
 *  - lays grill-bar sear stripes onto upward faces, widening with doneness
 *  - chars the rims and the hot edges
 *  - drops roughness as fat renders out (glisten)
 *  - adds salt/pepper specks when seasoned
 *  - bows the silhouette as it curls
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FoodDef } from './foods';

export interface CookState {
  uCookA: { value: number };
  uCookB: { value: number };
  uRough: { value: THREE.Vector2 };
  uCurl: { value: number };
  uSeason: { value: number };
  uStripe: { value: number };
  uSeed: { value: number };
  uRadius: { value: number };
}

export interface FoodVisual {
  root: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  state: CookState;
  setCook(a: number, b: number, avg: number): void;
  setHighlight(on: boolean): void;
  baseScale: number;
}

let materialId = 0;

const COOK_UNIFORM_DECL = /* glsl */ `
  varying vec3 vLocalP;
  varying vec3 vLocalN;
  uniform float uCookA;
  uniform float uCookB;
  uniform float uRoughA;
  uniform float uRoughB;
  uniform float uSeason;
  uniform float uStripe;
  uniform float uCurl;
  uniform float uSeed;
  uniform float uRadius;
  uniform vec3 uRawC;
  uniform vec3 uCookC;
  uniform vec3 uCharC;

  float gmHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
`;

function createCookMaterial(
  colors: { raw: number; cook: number; char: number },
  state: CookState,
  roughness: [number, number],
  metalness = 0.02,
  emissive = 0x000000,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: roughness[0],
    metalness,
    envMapIntensity: 0.5,
    emissive,
    emissiveIntensity: 0,
  });
  mat.customProgramCacheKey = () => `cookfood-${materialId++}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCookA = state.uCookA;
    shader.uniforms.uCookB = state.uCookB;
    shader.uniforms.uRoughA = { value: roughness[0] };
    shader.uniforms.uRoughB = { value: roughness[1] };
    shader.uniforms.uSeason = state.uSeason;
    shader.uniforms.uStripe = state.uStripe;
    shader.uniforms.uCurl = state.uCurl;
    shader.uniforms.uSeed = state.uSeed;
    shader.uniforms.uRadius = state.uRadius;
    shader.uniforms.uRawC = { value: new THREE.Color(colors.raw) };
    shader.uniforms.uCookC = { value: new THREE.Color(colors.cook) };
    shader.uniforms.uCharC = { value: new THREE.Color(colors.char) };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vLocalP;
         varying vec3 vLocalN;
         uniform float uCurl;
         uniform float uRadius;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vLocalP = position;
         vLocalN = normal;
         float rr = max(uRadius, 0.01);
         float bow = clamp((position.x * position.x) / (rr * rr), 0.0, 2.0);
         transformed.y += bow * uCurl * 0.055 + sin(position.z * 26.0) * uCurl * 0.006;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COOK_UNIFORM_DECL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float faceUp = smoothstep(-0.15, 0.2, vLocalN.y);
        float cook = mix(uCookB, uCookA, faceUp);

        // fine mottling so browning never looks like a flat gradient
        float fine = gmHash(floor(vLocalP.xz * 210.0) + uSeed);
        float blotch = gmHash(floor(vLocalP.xz * 22.0) + uSeed * 1.7);
        float mott = 0.9 + 0.16 * fine + 0.08 * blotch;

        // sear stripes from the grate bars, widening as the item cooks
        float bars = sin(vLocalP.x * uStripe + uSeed * 3.0) * 0.5 + 0.5;
        float stripe = smoothstep(0.52, 0.86, bars) * smoothstep(0.2, 0.62, abs(vLocalN.y));

        vec3 col = mix(uRawC, uCookC, smoothstep(0.04, 0.66, cook));
        float sear = smoothstep(0.30, 0.9, cook) * (0.35 + 0.65 * stripe);
        col = mix(col, uCharC, clamp(sear * 0.9, 0.0, 0.85));

        // rims catch more heat than the middle
        float rim = smoothstep(0.58, 1.0, length(vLocalP.xz) / max(uRadius, 0.01));
        col = mix(col, uCharC, rim * smoothstep(0.25, 0.85, cook) * 0.55);

        // fully carbonised
        float burnt = smoothstep(0.92, 1.15, cook);
        col = mix(col, uCharC * 0.55, burnt * 0.85);

        // salt & pepper specks
        float speck = step(0.955, gmHash(floor(vLocalP.xz * 330.0) + uSeed * 2.3));
        col += speck * uSeason * 0.55;

        // cooked food reads darker and richer than raw; keeps sear from clipping
        col *= mix(1.0, 0.6, smoothstep(0.15, 0.75, cook));
        diffuseColor.rgb = col * mott;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float roughCook = clamp((uCookA + uCookB) * 0.5, 0.0, 1.0);
        roughnessFactor = mix(uRoughA, uRoughB, smoothstep(0.0, 0.8, roughCook));
        roughnessFactor += (1.0 - smoothstep(0.1, 0.5, roughCook)) * 0.1;`,
      );
  };

  return mat;
}

function lathe(points: [number, number][], segments = 40): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0008), y)),
    segments,
  );
}

function makeStick(len: number, color: number): THREE.Mesh {
  const g = new THREE.CylinderGeometry(0.0028, 0.0028, len, 6);
  g.rotateZ(Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05 });
  return new THREE.Mesh(g, m);
}

export function buildFoodVisual(def: FoodDef): FoodVisual {
  const root = new THREE.Group();
  root.name = `food:${def.id}`;
  const mats: THREE.MeshStandardMaterial[] = [];

  const state: CookState = {
    uCookA: { value: 0 },
    uCookB: { value: 0 },
    uRough: { value: new THREE.Vector2(def.roughness[0], def.roughness[1]) },
    uCurl: { value: 0 },
    uSeason: { value: 0 },
    uStripe: { value: def.shape === 'patty' || def.shape === 'cap' ? 52 : 38 },
    uSeed: { value: Math.random() * 10 },
    uRadius: { value: Math.max(def.w, def.d) * 0.5 },
  };

  const mainMat = createCookMaterial(
    { raw: def.rawColor, cook: def.cookColor, char: def.charColor },
    state,
    def.roughness,
  );
  mats.push(mainMat);

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material = mainMat): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  const { w, h, d } = def;

  switch (def.shape) {
    case 'patty': {
      if (def.id === 'pineapple') {
        const g = new THREE.TorusGeometry(w * 0.4, h * 0.62, 10, 40);
        g.rotateX(Math.PI / 2);
        add(g);
      } else {
        add(
          lathe(
            [
              [0.001, -h / 2],
              [w * 0.4, -h / 2],
              [w * 0.47, -h * 0.36],
              [w * 0.5, -h * 0.1],
              [w * 0.49, h * 0.18],
              [w * 0.44, h * 0.4],
              [w * 0.3, h / 2],
              [0.001, h / 2 * 0.94],
            ],
            44,
          ),
        );
      }
      break;
    }
    case 'slab': {
      const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(h, d) * 0.38);
      if (def.id === 'bacon') {
        // two wavy strips
        root.clear();
        for (let s = 0; s < 2; s++) {
          const strip = new RoundedBoxGeometry(w, h, d * 0.42, 3, h * 0.45);
          const pos = strip.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            pos.setY(i, pos.getY(i) + Math.sin(x * 34 + s * 1.6) * 0.012);
          }
          strip.computeVertexNormals();
          const mesh = add(strip);
          mesh.position.z = (s === 0 ? -1 : 1) * d * 0.29;
          mesh.position.y = s * 0.004;
          mesh.rotation.y = (s === 0 ? 1 : -1) * 0.02;
        }
      } else if (def.id === 'chicken') {
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const bump = Math.sin(x * 26) * Math.cos(z * 31) * 0.006;
          pos.setY(i, pos.getY(i) + bump);
        }
        g.computeVertexNormals();
        add(g);
      } else {
        add(g);
      }
      break;
    }
    case 'cylinder': {
      const g = new THREE.CapsuleGeometry(h * 0.5, w - h, 6, 16);
      g.rotateZ(Math.PI / 2);
      add(g);
      break;
    }
    case 'cob': {
      const r = h * 0.52;
      const g = new THREE.CylinderGeometry(r, r * 0.92, w, 24, 16, false);
      g.rotateZ(Math.PI / 2);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const rad = Math.hypot(y, z) || 1;
        const ang = Math.atan2(z, y);
        const kern = Math.sin(x * 150) * Math.sin(ang * 10);
        const k = 1 + kern * 0.07;
        pos.setY(i, (y / rad) * rad * k);
        pos.setZ(i, (z / rad) * rad * k);
      }
      g.computeVertexNormals();
      add(g);
      const huskMat = new THREE.MeshStandardMaterial({ color: 0x5f7a35, roughness: 0.75, side: THREE.DoubleSide });
      mats.push(huskMat);
      for (let s = 0; s < 2; s++) {
        const hg = new THREE.ConeGeometry(r * 0.75, 0.06, 8, 1, true);
        hg.rotateZ(s === 0 ? Math.PI / 2 : -Math.PI / 2);
        const husk = new THREE.Mesh(hg, huskMat);
        husk.position.x = (s === 0 ? -1 : 1) * (w / 2 + 0.018);
        husk.position.y = -0.006;
        husk.castShadow = true;
        root.add(husk);
      }
      break;
    }
    case 'cap': {
      const capMat = createCookMaterial(
        { raw: def.rawColor, cook: def.cookColor, char: def.charColor },
        state,
        def.roughness,
      );
      mats.push(capMat);
      const cap = new THREE.Mesh(
        lathe(
          [
            [0.001, h * 0.4],
            [w * 0.22, h * 0.42],
            [w * 0.38, h * 0.34],
            [w * 0.47, h * 0.14],
            [w * 0.5, -h * 0.08],
            [w * 0.46, -h * 0.18],
            [w * 0.34, -h * 0.2],
            [0.001, -h * 0.17],
          ],
          36,
        ),
        capMat,
      );
      cap.castShadow = true;
      cap.receiveShadow = true;
      root.add(cap);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(w * 0.11, w * 0.15, h * 0.34, 12),
        capMat,
      );
      stem.position.y = -h * 0.26;
      stem.castShadow = true;
      root.add(stem);
      break;
    }
    case 'puff': {
      add(
        lathe(
          [
            [0.001, -h / 2],
            [w * 0.44, -h / 2],
            [w * 0.5, -h * 0.34],
            [w * 0.5, h * 0.26],
            [w * 0.44, h * 0.42],
            [w * 0.24, h * 0.5],
            [0.001, h * 0.51],
          ],
          32,
        ),
      );
      break;
    }
    case 'skewerVeg':
    case 'skewerShrimp': {
      root.add(makeStick(w + 0.06, 0xd8c9a8));
      const isVeg = def.shape === 'skewerVeg';
      const palette = isVeg
        ? [
            { raw: 0xd23f30, cook: 0x8e2c19, char: 0x1d120c }, // red pepper
            { raw: 0xe8dcc4, cook: 0xc09a63, char: 0x2a1c10 }, // onion
            { raw: 0x6f8f3a, cook: 0x4d6326, char: 0x1d1a0d }, // green pepper
            { raw: 0xe8dcc4, cook: 0xc09a63, char: 0x2a1c10 },
            { raw: 0xd23f30, cook: 0x8e2c19, char: 0x1d120c },
          ]
        : Array.from({ length: 5 }, () => ({ raw: 0xd6a493, cook: 0xf0754a, char: 0x301611 }));

      for (let i = 0; i < 5; i++) {
        const cm = createCookMaterial(palette[i], state, def.roughness, 0.02);
        mats.push(cm);
        const x = (i - 2) * 0.052;
        const size = i % 2 === 0 ? 0.06 : 0.05;
        const piece = new THREE.Mesh(
          new RoundedBoxGeometry(size, size * 1.02, size * 0.9, 2, 0.012),
          cm,
        );
        piece.position.x = x;
        piece.position.y = 0.004;
        piece.rotation.set(0.2 + i * 0.1, i * 0.7, 0.1 * i);
        piece.castShadow = true;
        piece.receiveShadow = true;
        root.add(piece);

        if (!isVeg) {
          const tail = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.03, 6), cm);
          tail.position.set(x, 0.021, 0.006);
          tail.rotation.z = 0.4;
          tail.castShadow = true;
          root.add(tail);
        }
      }
      break;
    }
  }

  // Marshamallow puffs up mid-cook, other items shrink as they render out.
  const setCook = (a: number, b: number, avg: number): void => {
    state.uCookA.value = a;
    state.uCookB.value = b;
    const c = Math.min(1, avg);
    state.uCurl.value = c * def.curl;
    const shrink = 1 - def.shrink * Math.pow(c, 1.4);
    const puff = def.id === 'marshmallow' ? 1 + Math.sin(Math.min(avg, 1) * Math.PI) * 0.16 : 1;
    root.scale.set(shrink * puff, shrink * (def.id === 'marshmallow' ? 0.94 : 0.88) * puff, shrink * puff);
  };

  const setHighlight = (on: boolean): void => {
    for (const m of mats) {
      m.emissive.setHex(on ? 0x3a1c06 : 0x000000);
      m.emissiveIntensity = on ? 0.85 : 0;
    }
  };

  setCook(0, 0, 0);

  return { root, mats, state, setCook, setHighlight, baseScale: 1 };
}
