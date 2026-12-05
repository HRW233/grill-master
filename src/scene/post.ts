/**
 * Post chain: HDR render → bloom → ACES tonemap + grade + vignette + grain.
 * Tone mapping and the sRGB transfer are done here, manually, so the chain is
 * predictable (renderer.toneMapping stays off and colorspace stays linear).
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uExposure: { value: 1.15 },
    uVignette: { value: 0.5 },
    uGrain: { value: 0.035 },
    uAberration: { value: 0.0016 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uHaze: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uExposure;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    uniform vec2 uResolution;
    varying vec2 vUv;

    vec3 aces(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float r2 = dot(dir, dir);

      // subtle chromatic aberration toward the edges
      vec2 off = dir * uAberration * (0.35 + r2);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - off).b;

      col *= uExposure;
      col = aces(col);

      // grade: cool the shadows, warm the highlights
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.86, 0.94, 1.1);
      vec3 highTint = vec3(1.07, 1.0, 0.9);
      col *= mix(shadowTint, highTint, smoothstep(0.1, 0.75, luma));
      col = mix(vec3(luma), col, 1.06);

      // vignette
      float vig = smoothstep(0.86, 0.28, r2 * 1.9);
      col *= mix(1.0, vig, uVignette * 0.72);

      // film grain, very low
      float g = hash(uv * uResolution + fract(uTime) * 91.7) - 0.5;
      col += g * uGrain * (1.0 - luma * 0.45);

      // sRGB transfer (the renderer's own conversion is disabled)
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostFX {
  readonly composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private finalPass: ShaderPass;
  quality: 'high' | 'low' = 'high';

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.17, 0.38, 1.15);
    this.composer.addPass(this.bloom);
    this.finalPass = new ShaderPass(FinalShader);
    this.composer.addPass(this.finalPass);
  }

  setQuality(q: 'high' | 'low'): void {
    this.quality = q;
    this.bloom.enabled = q === 'high';
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloom.setSize(width, height);
    (this.finalPass.uniforms.uResolution.value as THREE.Vector2).set(width * pixelRatio, height * pixelRatio);
    this.finalPass.uniforms.uExposure.value = 1.16;
    this.finalPass.uniforms.uVignette.value = 0.55;
    this.finalPass.uniforms.uGrain.value = 0.017;
  }

  render(time: number): void {
    this.finalPass.uniforms.uTime.value = time;
    this.composer.render();
  }

  setExposure(v: number): void {
    this.finalPass.uniforms.uExposure.value = v;
  }

  dispose(): void {
    this.composer.dispose();
    this.bloom.dispose();
  }
}
