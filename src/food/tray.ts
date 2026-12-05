/**
 * The raw-ingredient prep board. Twelve slots, restocking on a short delay so
 * the player never runs out mid-rush.
 */
import * as THREE from 'three';
import { FOOD_LIST, type FoodDef, type FoodId } from './foods';
import { buildFoodVisual, type FoodVisual } from './foodMesh';
import { PREP_BOARD } from '../scene/world';

interface Slot {
  def: FoodDef;
  visual: FoodVisual;
  root: THREE.Group;
  baseScale: number;
  hiddenUntil: number;
  popT: number;
}

export class RawTray {
  readonly group = new THREE.Group();
  readonly slots: Slot[] = [];
  readonly hitObjects: THREE.Object3D[] = [];
  private time = 0;

  constructor(scene: THREE.Scene) {
    const cols = 4;
    const rows = 3;
    const cellW = (PREP_BOARD.w - 0.1) / cols;
    const cellD = (PREP_BOARD.d - 0.08) / rows;

    FOOD_LIST.forEach((def, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = PREP_BOARD.x + (col - (cols - 1) / 2) * cellW;
      const z = PREP_BOARD.z + (row - (rows - 1) / 2) * cellD;

      const visual = buildFoodVisual(def);
      const root = visual.root;
      const maxDim = Math.max(def.w, def.d);
      const baseScale = Math.min(1.15, Math.max(0.5, (cellW * 0.82) / maxDim));
      root.scale.setScalar(baseScale);
      root.position.set(x, PREP_BOARD.top + def.h * 0.5 * baseScale, z);
      root.rotation.y = (Math.random() - 0.5) * 0.55;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      this.group.add(root);

      const pick = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(def.w, def.d) * 0.85, 8, 6),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      pick.position.y = def.h * 0.2;
      root.add(pick);
      pick.userData.foodId = def.id;
      pick.userData.tray = true;
      this.hitObjects.push(pick);

      this.slots.push({ def, visual, root, baseScale, hiddenUntil: 0, popT: 1 });
    });

    scene.add(this.group);
  }

  /** returns the food that was in that slot and hides it for a restock */
  take(id: FoodId): FoodDef | null {
    const slot = this.slots.find((s) => s.def.id === id);
    if (!slot) return null;
    if (slot.hiddenUntil > this.time) return null;
    slot.hiddenUntil = this.time + 2.2;
    slot.root.visible = false;
    return slot.def;
  }

  setHover(id: FoodId | null): void {
    for (const s of this.slots) s.visual.setHighlight(s.def.id === id);
  }

  slotPosition(id: FoodId): { x: number; z: number } | null {
    const s = this.slots.find((sl) => sl.def.id === id);
    return s ? { x: s.root.position.x, z: s.root.position.z } : null;
  }

  update(dt: number, t: number): void {
    this.time = t;
    for (const slot of this.slots) {
      if (!slot.root.visible && t >= slot.hiddenUntil) {
        slot.root.visible = true;
        slot.popT = 0;
        slot.visual.setHighlight(false);
      }
      if (slot.popT < 1) {
        slot.popT = Math.min(1, slot.popT + dt * 3.4);
        const e = 1 - Math.pow(1 - slot.popT, 3);
        const s = slot.baseScale * (0.55 + 0.45 * e);
        slot.root.scale.setScalar(s);
      }
    }
  }
}
