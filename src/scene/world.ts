/**
 * The backyard: dusk sky dome, lawn + brick patio, fence & hedge, picnic table,
 * cooler, prep/plating carts, string lights, and the full lighting rig.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { brickMaps, clothMaps, grassMaps, woodMaps } from './textures';

export const PREP_BOARD = { x: -1.32, z: 0.16, w: 0.9, d: 0.58, top: 0.968 };
export const PLATE_INFO = { x: 1.32, z: 0.04, y: 0.988, radius: 0.2 };
export const SALT_POS = new THREE.Vector3(0.95, 1.06, -0.12);
export const SPRAY_POS = new THREE.Vector3(1.66, 1.12, 0.19);

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform float uTime;

  float hash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
  }

  void main() {
    float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 zenith = vec3(0.012, 0.030, 0.078);
    vec3 mid = vec3(0.050, 0.085, 0.190);
    vec3 horizon = vec3(0.22, 0.095, 0.06);
    vec3 ground = vec3(0.045, 0.04, 0.05);

    vec3 col = mix(horizon, mid, smoothstep(0.50, 0.585, h));
    col = mix(col, zenith, smoothstep(0.575, 0.92, h));
    col = mix(col, ground, smoothstep(0.50, 0.38, h));

    // afterglow: a low sun just past the fence
    vec3 sunDir = normalize(vec3(-0.55, 0.055, -1.0));
    float sunAmt = pow(max(dot(vDir, sunDir), 0.0), 7.0);
    col += vec3(0.95, 0.40, 0.14) * sunAmt * 0.22;
    col += vec3(0.5, 0.22, 0.1) * pow(max(dot(vDir, sunDir), 0.0), 1.6) * 0.06;

    // faint early stars
    float s = hash(floor(vDir * 420.0));
    float star = smoothstep(0.9975, 1.0, s) * smoothstep(0.42, 0.85, h);
    col += vec3(0.8, 0.86, 1.0) * star * 0.8;
    s = hash(floor(vDir * 210.0) + 7.0);
    star = smoothstep(0.9985, 1.0, s) * smoothstep(0.5, 0.9, h);
    col += vec3(1.0, 0.9, 0.75) * star * 0.9;

    // slow drift of thin cloud bands
    float cloud = smoothstep(0.55, 0.95, sin(vDir.x * 3.0 + vDir.z * 2.0 + uTime * 0.01) * 0.5 + 0.5);
    col += vec3(0.05, 0.06, 0.09) * cloud * smoothstep(0.5, 0.75, h) * 0.5;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function std(
  maps: { map?: THREE.Texture; roughnessMap?: THREE.Texture; metalnessMap?: THREE.Texture; bumpMap?: THREE.Texture },
  opts: THREE.MeshStandardMaterialParameters & { color?: number } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7,
    metalness: 0.1,
    envMapIntensity: 0.45,
    ...maps,
    ...opts,
  });
}

export class World {
  readonly skyMat: THREE.ShaderMaterial;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly plateGroup = new THREE.Group();
  readonly shaker: THREE.Group;
  readonly sprayBottle: THREE.Group;
  private bulbMats: THREE.MeshStandardMaterial[] = [];
  private lanternMat: THREE.MeshStandardMaterial;
  private saltT = 0;
  private sprayT = 0;
  private bulbLights: THREE.PointLight[] = [];

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, quality: 'high' | 'low') {
    /* ------------------------------------------------------------- sky */
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 24), this.skyMat);
    sky.frustumCulled = false;
    scene.add(sky);

    scene.fog = new THREE.FogExp2(0x0b1422, 0.036);

    // reflections come from a tiny PMREM bake of the same sky
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), this.skyMat.clone());
    envScene.add(envSky);
    envScene.add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x1a1a12 }),
      ),
    );
    const envRT = pmrem.fromScene(envScene, 0.04, 0.1, 100);
    scene.environment = envRT.texture;
    pmrem.dispose();

    /* ---------------------------------------------------------- ground */
    const grass = grassMaps();
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70).rotateX(-Math.PI / 2),
      std(grass, { color: 0x8fa06a, roughness: 0.95, metalness: 0, envMapIntensity: 0.15 }),
    );
    lawn.receiveShadow = true;
    scene.add(lawn);

    const brick = brickMaps();
    const patio = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 3.9).rotateX(-Math.PI / 2),
      std(brick, { color: 0xb0a194, roughness: 0.92, metalness: 0, envMapIntensity: 0.2 }),
    );
    patio.position.set(0, 0.006, 0.32);
    patio.receiveShadow = true;
    scene.add(patio);

    const stoneMat = std(woodMaps('#8a8376', 12, [2, 2]), { roughness: 0.95, metalness: 0 });
    const stoneGeo = new RoundedBoxGeometry(0.26, 0.05, 0.12, 2, 0.01);
    for (let i = 0; i < 16; i++) {
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.position.set(-1.95 + i * 0.26, 0.028, 2.24);
      stone.receiveShadow = true;
      scene.add(stone);
    }

    /* ------------------------------------------------- fence / hedge */
    const wood = woodMaps('#5c3a22', 3, [1, 2]);
    const fenceMat = std(wood, { color: 0x5a4632, roughness: 0.95, metalness: 0, envMapIntensity: 0.15 });
    const plankGeo = new THREE.BoxGeometry(0.24, 1.12, 0.035);
    for (let i = 0; i < 46; i++) {
      const plank = new THREE.Mesh(plankGeo, fenceMat);
      plank.position.set(-5.4 + i * 0.24, 0.56, -4.05);
      plank.rotation.z = (Math.random() - 0.5) * 0.014;
      plank.receiveShadow = true;
      scene.add(plank);
    }
    const railMat = std(wood, { color: 0x6f5a3f, roughness: 0.9 });
    for (const y of [0.35, 0.9]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(11, 0.08, 0.05), railMat);
      rail.position.set(0, y, -4.0);
      scene.add(rail);
    }

    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x1b2913, roughness: 1, metalness: 0, envMapIntensity: 0.1 });
    const hedgeGeo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 16; i++) {
      const bush = new THREE.Mesh(hedgeGeo, hedgeMat);
      bush.position.set(-6.5 + i * 0.86, 0.5 + Math.random() * 0.2, -3.55 - Math.random() * 0.45);
      bush.scale.set(0.6 + Math.random() * 0.3, 0.4 + Math.random() * 0.22, 0.55);
      bush.receiveShadow = true;
      scene.add(bush);
    }

    // distant tree silhouettes (unlit so they stay true silhouettes)
    const treeMat = new THREE.MeshBasicMaterial({ color: 0x091310 });
    for (let i = 0; i < 11; i++) {
      const x = -14 + i * 2.8 + Math.random() * 1.4;
      const s = 0.85 + Math.random() * 0.75;
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45 * s, 1), treeMat);
      crown.position.set(x, 1.9 + 1.7 * s, -8 - Math.random() * 3.2);
      crown.scale.set(1, 1.25, 1);
      scene.add(crown);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.6, 6), treeMat);
      trunk.position.set(x, 1.3, crown.position.z);
      scene.add(trunk);
    }

    // warm window glow in the far house
    const windowGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.9),
      new THREE.MeshBasicMaterial({ color: 0x2a1a0c }),
    );
    windowGlow.position.set(-9.5, 2.2, -12);
    scene.add(windowGlow);

    /* -------------------------------------------------------- lighting */
    this.hemi = new THREE.HemisphereLight(0x3f5f90, 0x2a1a0a, 0.9);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffb078, 1.55);
    this.sun.position.set(-2.6, 5.4, 4.2);
    this.sun.target.position.set(0, 0.85, -0.1);
    this.sun.castShadow = true;
    const sm = quality === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    this.sun.shadow.camera.left = -3.6;
    this.sun.shadow.camera.right = 3.6;
    this.sun.shadow.camera.top = 3.6;
    this.sun.shadow.camera.bottom = -3.2;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 16;
    this.sun.shadow.bias = -0.0007;
    this.sun.shadow.normalBias = 0.022;
    scene.add(this.sun, this.sun.target);

    const fill = new THREE.DirectionalLight(0x5f86c8, 0.32);
    fill.position.set(4, 3.2, -4);
    scene.add(fill);

    // gentle front fill so cast-iron faces do not go fully black
    const frontFill = new THREE.DirectionalLight(0xffc9a0, 0.4);
    frontFill.position.set(0.6, 2.2, 5);
    scene.add(frontFill);

    /* -------------------------------------------------- string lights */
    const postMat = std(wood, { color: 0x4a3524, roughness: 0.88, metalness: 0.02 });
    const postGeo = new THREE.CylinderGeometry(0.036, 0.048, 2.5, 8);
    for (const x of [-3.3, 3.3]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x, 1.25, -0.95);
      post.castShadow = true;
      scene.add(post);
    }

    const wirePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const x = -3.3 + t * 6.6;
      const sag = Math.sin(t * Math.PI) * 0.42;
      wirePts.push(new THREE.Vector3(x, 2.48 - sag, -0.95 + Math.sin(t * Math.PI * 2) * 0.05));
    }
    const wireCurve = new THREE.CatmullRomCurve3(wirePts);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(wireCurve, 40, 0.007, 4, false),
      new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.8 }),
    );
    scene.add(wire);

    const bulbGeo = new THREE.SphereGeometry(0.042, 10, 8);
    const capGeo = new THREE.ConeGeometry(0.03, 0.05, 8, 1, true);
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a2a,
      metalness: 0.8,
      roughness: 0.4,
      side: THREE.DoubleSide,
    });
    for (let i = 1; i < 18; i++) {
      const p = wireCurve.getPoint(i / 18);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x4a3520,
        emissive: new THREE.Color(0xffcb8a),
        emissiveIntensity: 1.5,
        roughness: 0.35,
        metalness: 0.2,
      });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.copy(p).add(new THREE.Vector3(0, -0.055, 0));
      scene.add(bulb);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.copy(p).add(new THREE.Vector3(0, -0.012, 0));
      scene.add(cap);
      this.bulbMats.push(mat);

      if (i === 4 || i === 9 || i === 14) {
        const pl = new THREE.PointLight(0xffb264, 2.6, 5.5, 2);
        pl.position.copy(p).add(new THREE.Vector3(0, -0.12, 0));
        scene.add(pl);
        this.bulbLights.push(pl);
      }
    }

    /* ---------------------------------------------------- picnic table */
    const tableMat = std(woodMaps('#7a4b27', 9, [2, 1]), {
      color: 0xc7a077,
      roughness: 0.82,
      metalness: 0.02,
    });
    const table = new THREE.Group();
    const top = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.075, 0.95, 3, 0.012), tableMat);
    top.position.y = 0.76;
    top.castShadow = true;
    top.receiveShadow = true;
    table.add(top);
    for (const z of [-0.33, 0.33]) {
      const bench = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.06, 0.27, 3, 0.01), tableMat);
      bench.position.set(0, 0.45, z * 2.1);
      bench.castShadow = true;
      bench.receiveShadow = true;
      table.add(bench);
    }
    for (const x of [-0.75, 0.75]) {
      for (const z of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.78, 8), tableMat);
        leg.position.set(x, 0.39, z * 0.36);
        leg.rotation.x = z * 0.18;
        leg.castShadow = true;
        table.add(leg);
      }
    }
    table.position.set(-2.85, 0, -1.55);
    table.rotation.y = 0.22;
    scene.add(table);

    // lantern on the table
    this.lanternMat = new THREE.MeshStandardMaterial({
      color: 0x3a2412,
      emissive: new THREE.Color(0xffa94d),
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.2, 8), this.lanternMat);
    lantern.position.set(-2.75, 0.9, -1.5);
    scene.add(lantern);
    const lanternLight = new THREE.PointLight(0xffa04a, 1.2, 3.2, 2);
    lanternLight.position.set(-2.75, 1.02, -1.5);
    scene.add(lanternLight);

    /* --------------------------------------------------------- cooler */
    const coolerBody = std(woodMaps('#9aa6ad', 44, [1, 1]), {
      color: 0x3f6f8f,
      roughness: 0.5,
      metalness: 0.05,
    });
    const cooler = new THREE.Group();
    const cbody = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.42, 0.44, 3, 0.05), coolerBody);
    cbody.position.y = 0.21;
    cbody.castShadow = true;
    cbody.receiveShadow = true;
    cooler.add(cbody);
    const clid = new THREE.Mesh(
      new RoundedBoxGeometry(0.75, 0.09, 0.47, 3, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xd8dee2, roughness: 0.4, metalness: 0.05 }),
    );
    clid.position.y = 0.46;
    clid.castShadow = true;
    cooler.add(clid);
    const chandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.015, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x9aa2a8, metalness: 0.9, roughness: 0.3 }),
    );
    chandle.rotation.z = Math.PI / 2;
    chandle.position.set(0.37, 0.34, 0);
    cooler.add(chandle);
    cooler.position.set(2.75, 0, 1.0);
    cooler.rotation.y = -0.35;
    scene.add(cooler);

    /* ----------------------------------------------------------- carts */
    const cartMat = std(woodMaps('#7d4c26', 14, [2, 2]), {
      color: 0xb98d63,
      roughness: 0.8,
    });
    this.buildCart(scene, cartMat, PREP_BOARD.x, PREP_BOARD.z, PREP_BOARD.w, PREP_BOARD.d, PREP_BOARD.top);
    const platingW = 0.9;
    this.buildCart(scene, cartMat, 1.32, PREP_BOARD.z, platingW, 0.54, 0.96);

    // cutting board on the prep cart
    const boardMat = std(woodMaps('#b98a55', 31, [2, 2]), { color: 0xd8b183, roughness: 0.62 });
    const board = new THREE.Mesh(
      new RoundedBoxGeometry(PREP_BOARD.w - 0.08, 0.024, PREP_BOARD.d - 0.06, 3, 0.012),
      boardMat,
    );
    board.position.set(PREP_BOARD.x, PREP_BOARD.top - 0.012, PREP_BOARD.z);
    board.receiveShadow = true;
    scene.add(board);

    // red cloth runner under the plate stack
    const cloth = clothMaps();
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.006, 0.36),
      std(cloth, { color: 0xb8443a, roughness: 0.9 }),
    );
    runner.position.set(PLATE_INFO.x, 0.964, PLATE_INFO.z);
    scene.add(runner);

    /* --------------------------------------------------- plate stack */
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xf3ecdd,
      roughness: 0.26,
      metalness: 0.02,
      envMapIntensity: 0.9,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c2,
      roughness: 0.3,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const plateGeo = new THREE.LatheGeometry(
      [
        [0.001, 0],
        [0.1, 0.004],
        [0.17, 0.014],
        [0.195, 0.026],
        [0.196, 0.032],
        [0.178, 0.03],
        [0.11, 0.018],
        [0.001, 0.012],
      ].map((p) => new THREE.Vector2(p[0], p[1])),
      40,
    );
    const plateRimGeo = new THREE.TorusGeometry(0.196, 0.006, 6, 40);
    plateRimGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 5; i++) {
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(PLATE_INFO.x, 0.966 + i * 0.026, PLATE_INFO.z);
      plate.castShadow = true;
      plate.receiveShadow = true;
      this.plateGroup.add(plate);
      const rim = new THREE.Mesh(plateRimGeo, rimMat);
      rim.position.set(0, 0.031, 0);
      plate.add(rim);
    }
    scene.add(this.plateGroup);

    /* -------------------------------------------------- salt shaker */
    this.shaker = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({
      color: 0xdfe8ea,
      roughness: 0.18,
      metalness: 0,
      transparent: true,
      opacity: 0.55,
    });
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.1, 14), glass);
    jar.position.y = 0.05;
    this.shaker.add(jar);
    const saltFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.032, 0.055, 12),
      new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.9 }),
    );
    saltFill.position.y = 0.036;
    this.shaker.add(saltFill);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.033, 0.024, 14),
      new THREE.MeshStandardMaterial({ color: 0x9aa2a6, metalness: 0.9, roughness: 0.32 }),
    );
    cap.position.y = 0.11;
    this.shaker.add(cap);
    this.shaker.position.copy(SALT_POS).setY(0.986);
    this.shaker.castShadow = true;
    scene.add(this.shaker);

    /* --------------------------------------------------- spray bottle */
    this.sprayBottle = new THREE.Group();
    const bottleMat = new THREE.MeshStandardMaterial({
      color: 0x2f7fa8,
      roughness: 0.3,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
    });
    const bottle = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.2, 0.075, 3, 0.03), bottleMat);
    bottle.position.y = 0.1;
    this.sprayBottle.add(bottle);
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.03, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: 0x25303a, roughness: 0.45 }),
    );
    neck.position.y = 0.23;
    this.sprayBottle.add(neck);
    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.02, 0.11),
      new THREE.MeshStandardMaterial({ color: 0x25303a, roughness: 0.45 }),
    );
    trigger.position.set(0, 0.2, -0.06);
    this.sprayBottle.add(trigger);
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.045, 8).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xcfd6da, metalness: 0.6, roughness: 0.3 }),
    );
    nozzle.position.set(0, 0.235, -0.12);
    this.sprayBottle.add(nozzle);
    this.sprayBottle.position.set(SPRAY_POS.x, 0.97, SPRAY_POS.z);
    this.sprayBottle.rotation.y = -0.4;
    scene.add(this.sprayBottle);

    /* ------------------------------------------------------ grass tufts */
    const tuftGeo = new THREE.ConeGeometry(0.03, 0.11, 4);
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0x33431f, roughness: 1 });
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, 90);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 90; i++) {
      const edge = Math.random() > 0.5 ? 1 : -1;
      const x = -3.4 + Math.random() * 6.8;
      const z = edge > 0 ? 2.3 + Math.random() * 1.2 : -2.6 - Math.random() * 1.4;
      dummy.position.set(x, 0.05, z);
      dummy.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * 3, (Math.random() - 0.5) * 0.4);
      dummy.scale.setScalar(0.7 + Math.random() * 0.9);
      dummy.updateMatrix();
      tufts.setMatrixAt(i, dummy.matrix);
    }
    scene.add(tufts);
  }

  private buildCart(
    scene: THREE.Scene,
    mat: THREE.Material,
    x: number,
    z: number,
    w: number,
    d: number,
    top: number,
  ): void {
    const g = new THREE.Group();
    const topMesh = new THREE.Mesh(new RoundedBoxGeometry(w + 0.06, 0.055, d + 0.06, 3, 0.012), mat);
    topMesh.position.y = top - 0.028;
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    g.add(topMesh);

    const legMat = new THREE.MeshStandardMaterial({ color: 0x36302a, metalness: 0.7, roughness: 0.45 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, top - 0.06, 8), legMat);
        leg.position.set(sx * (w / 2 - 0.06), (top - 0.06) / 2, sz * (d / 2 - 0.06));
        leg.castShadow = true;
        g.add(leg);
      }
    }
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.02, d - 0.08), mat);
    shelf.position.y = 0.18;
    shelf.castShadow = true;
    g.add(shelf);

    g.position.set(x, 0, z);
    scene.add(g);
  }

  shakeSalt(): void {
    this.saltT = 0.42;
  }

  pumpSpray(): void {
    this.sprayT = 0.4;
  }

  update(t: number, dt: number): void {
    this.skyMat.uniforms.uTime.value = t;

    for (let i = 0; i < this.bulbMats.length; i++) {
      const flick = 0.9 + Math.sin(t * 1.7 + i * 1.3) * 0.06 + Math.sin(t * 7.3 + i) * 0.03;
      this.bulbMats[i].emissiveIntensity = 1.45 * flick;
    }
    for (let i = 0; i < this.bulbLights.length; i++) {
      this.bulbLights[i].intensity = 2.4 + Math.sin(t * 1.2 + i * 2.1) * 0.2;
    }
    this.lanternMat.emissiveIntensity = 0.55 + Math.sin(t * 3.1) * 0.06 + Math.sin(t * 11.0) * 0.03;

    const jitter = this.saltT > 0 ? Math.sin(this.saltT * 60) * 0.25 : 0;
    this.shaker.rotation.z = jitter;
    this.shaker.rotation.x = this.saltT > 0 ? -0.55 : 0;
    this.saltT = Math.max(0, this.saltT - dt);

    if (this.sprayT > 0) {
      this.sprayT = Math.max(0, this.sprayT - dt);
      this.sprayBottle.rotation.x = -0.25 * Math.sin((1 - this.sprayT / 0.4) * Math.PI);
      this.sprayBottle.position.y = 0.97 + 0.012 * Math.sin((1 - this.sprayT / 0.4) * Math.PI);
    } else {
      this.sprayBottle.rotation.x *= 0.9;
      this.sprayBottle.position.y += (0.97 - this.sprayBottle.position.y) * Math.min(1, dt * 10);
    }
  }
}
