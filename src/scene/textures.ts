/**
 * All surface art is generated here at boot — no image files, no CDN.
 * Canvas textures are deliberately small (128–512px) so the splash stays short.
 */
import * as THREE from 'three';

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number, h = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

function tex(
  c: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
  repeat: [number, number] = [1, 1],
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = colorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Fill with layered value noise splotches — used for roughness and grime. */
function splotch(
  ctx: CanvasRenderingContext2D,
  size: number,
  base: number,
  spread: number,
  count: number,
  seed: number,
  alpha = 0.16,
) {
  const r = rng(seed);
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const v = Math.round(base + (r() - 0.5) * spread * 2);
    const rad = 2 + r() * size * 0.12;
    const g = ctx.createRadialGradient(r() * size, r() * size, 0, 0, 0, rad);
    g.addColorStop(0, `rgba(${v},${v},${v},${alpha})`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctx.save();
    ctx.translate(r() * size, r() * size);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    void g;
  }
}

export interface SurfaceMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
}

/* ------------------------------------------------------------------ metal */
export function steelMaps(): SurfaceMaps {
  const size = 256;
  const r = rng(11);
  const [c, ctx] = canvas(size);
  // brushed steel: long horizontal streaks
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#9aa1a8');
  grad.addColorStop(0.45, '#c3c9cf');
  grad.addColorStop(1, '#8b9299');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const y = r() * size;
    ctx.strokeStyle = `rgba(${r() > 0.5 ? '255,255,255' : '20,24,30'},${0.02 + r() * 0.07})`;
    ctx.lineWidth = 0.5 + r() * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (r() - 0.5) * 2);
    ctx.stroke();
  }
  // heat discolouration near one edge
  const hg = ctx.createLinearGradient(0, size, size, 0);
  hg.addColorStop(0, 'rgba(120,70,30,0.16)');
  hg.addColorStop(0.4, 'rgba(120,70,30,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, size, size);

  const [rc, rctx] = canvas(size);
  splotch(rctx, size, 120, 40, 140, 3, 0.2);
  for (let i = 0; i < 90; i++) {
    const y = r() * size;
    rctx.strokeStyle = `rgba(${r() > 0.5 ? '200,200,200' : '60,60,60'},0.18)`;
    rctx.lineWidth = r() * 2;
    rctx.beginPath();
    rctx.moveTo(0, y);
    rctx.lineTo(size, y);
    rctx.stroke();
  }

  const [mc, mctx] = canvas(size);
  mctx.fillStyle = 'rgb(240,240,240)';
  mctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 120; i++) {
    mctx.fillStyle = `rgba(120,120,120,${0.05 + r() * 0.15})`;
    mctx.beginPath();
    mctx.ellipse(r() * size, r() * size, r() * 20 + 2, r() * 4 + 1, 0, 0, Math.PI * 2);
    mctx.fill();
  }

  return {
    map: tex(c, THREE.SRGBColorSpace, [2, 2]),
    roughnessMap: tex(rc, THREE.NoColorSpace, [2, 2]),
    metalnessMap: tex(mc, THREE.NoColorSpace, [2, 2]),
    bumpMap: tex(rc, THREE.NoColorSpace, [2, 2]),
  };
}

export function castIronMaps(): SurfaceMaps {
  const size = 256;
  const r = rng(29);
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#42423f';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 500; i++) {
    const rad = 1 + r() * 9;
    const v = 34 + Math.floor(r() * 58);
    ctx.fillStyle = `rgba(${v},${v},${v + 2},${0.25 + r() * 0.4})`;
    ctx.beginPath();
    ctx.arc(r() * size, r() * size, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // faint rust bloom
  for (let i = 0; i < 16; i++) {
    const g = ctx.createRadialGradient(r() * size, r() * size, 0, r() * size, r() * size, 12 + r() * 26);
    g.addColorStop(0, 'rgba(122,62,30,0.16)');
    g.addColorStop(1, 'rgba(122,62,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const [rc, rctx] = canvas(size);
  splotch(rctx, size, 150, 55, 200, 7, 0.24);
  // cooking oil sheen patches
  for (let i = 0; i < 24; i++) {
    rctx.fillStyle = 'rgba(70,70,70,0.25)';
    rctx.beginPath();
    rctx.ellipse(r() * size, r() * size, 8 + r() * 26, 5 + r() * 12, r() * 3, 0, Math.PI * 2);
    rctx.fill();
  }

  return {
    map: tex(c, THREE.SRGBColorSpace, [2, 2]),
    roughnessMap: tex(rc, THREE.NoColorSpace, [2, 2]),
    bumpMap: tex(rc, THREE.NoColorSpace, [2, 2]),
  };
}

/* ------------------------------------------------------------------- wood */
export function woodMaps(base = '#7b4a24', seed = 5, repeat: [number, number] = [1, 1]): SurfaceMaps {
  const size = 256;
  const r = rng(seed);
  const [c, ctx] = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 170; i++) {
    const y = r() * size;
    const w = 0.6 + r() * 2.6;
    ctx.strokeStyle = `rgba(${r() > 0.5 ? '255,225,190' : '35,18,8'},${0.03 + r() * 0.09})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 16) {
      ctx.lineTo(x, y + Math.sin((x / size) * Math.PI * (2 + r() * 3) + i) * (1 + r() * 3));
    }
    ctx.stroke();
  }
  // knots
  for (let i = 0; i < 4; i++) {
    const x = r() * size;
    const y = r() * size;
    for (let k = 0; k < 5; k++) {
      ctx.strokeStyle = `rgba(30,15,6,${0.12 - k * 0.02})`;
      ctx.lineWidth = 1 + k * 0.5;
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + k * 4, 2 + k * 2.4, r(), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const [rc, rctx] = canvas(size);
  splotch(rctx, size, 150, 30, 90, seed + 1, 0.15);
  for (let i = 0; i < 120; i++) {
    rctx.strokeStyle = `rgba(${r() > 0.5 ? '210,210,210' : '110,110,110'},0.14)`;
    rctx.lineWidth = r() * 2;
    const y = r() * size;
    rctx.beginPath();
    rctx.moveTo(0, y);
    rctx.lineTo(size, y);
    rctx.stroke();
  }

  return {
    map: tex(c, THREE.SRGBColorSpace, repeat),
    roughnessMap: tex(rc, THREE.NoColorSpace, repeat),
    bumpMap: tex(rc, THREE.NoColorSpace, repeat),
  };
}

/* ------------------------------------------------------------------ brick */
export function brickMaps(): SurfaceMaps {
  const size = 512;
  const r = rng(41);
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#201a18';
  ctx.fillRect(0, 0, size, size);
  const bw = 96;
  const bh = 44;
  for (let row = 0; row < Math.ceil(size / bh); row++) {
    const off = row % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col < Math.ceil(size / bw) + 1; col++) {
      const x = col * bw + off;
      const y = row * bh;
      const tone = 0.7 + r() * 0.45;
      const warm = 0.85 + r() * 0.3;
      const rr = Math.round(96 * tone * warm);
      const gg = Math.round(63 * tone * warm);
      const bb = Math.round(52 * tone * warm);
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      // speckle
      for (let s = 0; s < 24; s++) {
        ctx.fillStyle = `rgba(${r() > 0.5 ? '255,220,190' : '20,10,8'},${0.03 + r() * 0.07})`;
        ctx.fillRect(x + 4 + r() * (bw - 10), y + 4 + r() * (bh - 10), 2 + r() * 6, 1 + r() * 4);
      }
      // worn top edge
      ctx.fillStyle = `rgba(255,225,200,${0.03 + r() * 0.04})`;
      ctx.fillRect(x + 4, y + 4, bw - 8, 2);
    }
  }
  // grime wash
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 10, size * 0.5, size * 0.5, size * 0.7);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const [bc, bctx] = canvas(size);
  bctx.fillStyle = '#2b2b2b';
  bctx.fillRect(0, 0, size, size);
  for (let row = 0; row < Math.ceil(size / bh); row++) {
    const off = row % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col < Math.ceil(size / bw) + 1; col++) {
      const x = col * bw + off;
      const y = row * bh;
      bctx.fillStyle = `rgb(${120 + Math.floor(r() * 60)},${120 + Math.floor(r() * 60)},${120 + Math.floor(r() * 60)})`;
      bctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }

  const [rc, rctx] = canvas(size);
  splotch(rctx, size, 165, 50, 220, 13, 0.2);

  return {
    map: tex(c, THREE.SRGBColorSpace, [4, 4]),
    roughnessMap: tex(rc, THREE.NoColorSpace, [4, 4]),
    bumpMap: tex(bc, THREE.NoColorSpace, [4, 4]),
  };
}

/* ------------------------------------------------------------------ grass */
export function grassMaps(): SurfaceMaps {
  const size = 256;
  const r = rng(77);
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#22301a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const g = 40 + Math.floor(r() * 60);
    ctx.strokeStyle = `rgba(${Math.floor(g * 0.55)},${g + 20},${Math.floor(g * 0.4)},${0.12 + r() * 0.3})`;
    ctx.lineWidth = 0.8 + r() * 1.6;
    const x = r() * size;
    const y = r() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 5, y - 2 - r() * 7);
    ctx.stroke();
  }
  const [rc, rctx] = canvas(size);
  splotch(rctx, size, 205, 35, 80, 4, 0.2);

  return {
    map: tex(c, THREE.SRGBColorSpace, [10, 10]),
    roughnessMap: tex(rc, THREE.NoColorSpace, [10, 10]),
  };
}

/* --------------------------------------------------------------- sprites */
export function softCircleTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return tex(c, THREE.SRGBColorSpace);
}

export function smokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = canvas(size);
  const r = rng(9);
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) {
    const x = size / 2 + (r() - 0.5) * size * 0.55;
    const y = size / 2 + (r() - 0.5) * size * 0.55;
    const rad = size * (0.1 + r() * 0.24);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(255,255,255,${0.1 + r() * 0.1})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return tex(c, THREE.SRGBColorSpace);
}

export function flameTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size * 0.68, 2, size / 2, size * 0.6, size * 0.46);
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.25, 'rgba(255,205,105,0.95)');
  g.addColorStop(0.55, 'rgba(255,108,26,0.75)');
  g.addColorStop(1, 'rgba(180,30,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(size / 2, size * 0.58, size * 0.3, size * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  return tex(c, THREE.SRGBColorSpace);
}

export function sparkTexture(): THREE.CanvasTexture {
  const size = 64;
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(0.3, 'rgba(255,190,90,0.9)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return tex(c, THREE.SRGBColorSpace);
}

export function contactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.4, 'rgba(0,0,0,0.4)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return tex(c, THREE.SRGBColorSpace);
}

/** Fake heat-haze sheet: soft rising streaks, additive. */
export function hazeTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const [c, ctx] = canvas(w, h);
  const r = rng(3);
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 6 + r() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.02 + r() * 0.05;
    g.addColorStop(0, `rgba(255,235,215,${a})`);
    g.addColorStop(1, 'rgba(255,235,215,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return tex(c, THREE.SRGBColorSpace);
}

/** Wooden sign / label art for the title screen is CSS-only; this is a ribbon for the cart. */
export function clothMaps(): SurfaceMaps {
  const size = 128;
  const r = rng(18);
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#b8443a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size; i += 3) {
    ctx.fillStyle = `rgba(255,${180 + r() * 40},${150 + r() * 40},${0.04 + r() * 0.06})`;
    ctx.fillRect(0, i, size, 1);
  }
  const [rc, rctx] = canvas(size);
  splotch(rctx, size, 200, 20, 60, 2, 0.2);
  return {
    map: tex(c, THREE.SRGBColorSpace, [1, 1]),
    roughnessMap: tex(rc, THREE.NoColorSpace, [1, 1]),
  };
}
