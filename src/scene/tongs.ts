/**
 * The tongs, modelled and animated in world space so they read as a real tool
 * reaching from the chef's hand to the food.
 */
import * as THREE from 'three';
import { steelMaps, woodMaps } from './textures';

export class Tongs {
  readonly group = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private steel: THREE.Material;
  private wood: THREE.Material;
  private closeAmount = 0;
  private aim = new THREE.Vector3();

  constructor() {
    const steel = steelMaps();
    const wood = woodMaps('#6b3d1e', 21);
    this.steel = new THREE.MeshStandardMaterial({
      color: 0xbfc6cd,
      metalness: 0.92,
      roughness: 0.34,
      map: steel.map,
      roughnessMap: steel.roughnessMap,
      metalnessMap: steel.metalnessMap,
      bumpMap: steel.bumpMap,
      bumpScale: 0.02,
      envMapIntensity: 1,
    });
    this.wood = new THREE.MeshStandardMaterial({
      color: 0xb98a5a,
      map: wood.map,
      roughnessMap: wood.roughnessMap,
      roughness: 0.62,
      metalness: 0.02,
    });

    this.buildArm(this.leftArm, 1);
    this.buildArm(this.rightArm, -1);
    this.group.add(this.leftArm, this.rightArm);
    this.group.visible = false;
    this.group.renderOrder = 2;
  }

  private buildArm(arm: THREE.Group, side: number): void {
    // runs from z=0 (at the hand) to z=-1 (tip); scaled along z to the reach
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 1), this.steel);
    shaft.position.set(0, 0, -0.5);
    shaft.castShadow = true;
    arm.add(shaft);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.024, 0.24, 12), this.wood);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, side * 0.006, -0.02);
    handle.castShadow = true;
    arm.add(handle);

    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 10), this.steel);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.z = -0.16;
    arm.add(hinge);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.09), this.steel);
    tip.position.set(0, -side * 0.018, -0.975);
    tip.rotation.x = side * 0.4;
    tip.castShadow = true;
    arm.add(tip);

    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), this.steel);
    rivet.position.z = -0.16;
    arm.add(rivet);
  }

  addTo(scene: THREE.Scene): void {
    scene.add(this.group);
  }

  /** point the tongs at a world target, closing when holding */
  update(
    dt: number,
    camera: THREE.Camera,
    target: THREE.Vector3 | null,
    holding: boolean,
    visible: boolean,
  ): void {
    this.group.visible = visible;
    if (!visible) return;

    const handOffset = new THREE.Vector3(0.36, -0.46, -0.34).applyQuaternion(camera.quaternion);
    const hand = camera.position.clone().add(handOffset);
    const aim = target ?? new THREE.Vector3(0, 1.02, -0.1);
    this.aim.lerp(aim, Math.min(1, dt * 14));

    const dist = Math.min(2.2, Math.max(0.5, hand.distanceTo(this.aim)));
    this.group.position.lerp(hand, Math.min(1, dt * 18));
    this.group.lookAt(this.aim);
    this.group.scale.z = dist * 1.02;
    this.group.rotation.z += holding ? 0.04 : -0.06;

    this.closeAmount += ((holding ? 1 : 0) - this.closeAmount) * Math.min(1, dt * 12);
    const splay = 0.16 * (1 - this.closeAmount) + 0.02;
    this.leftArm.rotation.y = splay;
    this.rightArm.rotation.y = -splay;
    this.leftArm.rotation.x = -splay * 0.35;
    this.rightArm.rotation.x = splay * 0.35;
  }

  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.steel.dispose();
    this.wood.dispose();
  }
}
