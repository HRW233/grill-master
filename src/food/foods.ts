/**
 * Food catalogue. Every value here is hand-tuned gameplay data: cook rates,
 * ideal doneness bands, flare-up risk, fat content and the geometric "signature"
 * that makes each item read differently on the grate.
 */

export type FoodId =
  | 'patty'
  | 'steak'
  | 'chicken'
  | 'hotdog'
  | 'bacon'
  | 'corn'
  | 'skewerVeg'
  | 'skewerShrimp'
  | 'mushroom'
  | 'halloumi'
  | 'pineapple'
  | 'marshmallow';

export type FoodShape = 'patty' | 'slab' | 'cylinder' | 'cob' | 'skewerVeg' | 'skewerShrimp' | 'cap' | 'puff';

export interface FoodDef {
  id: FoodId;
  name: string;
  short: string;
  shape: FoodShape;
  /** metres */
  w: number;
  h: number;
  d: number;
  rawColor: number;
  cookColor: number;
  charColor: number;
  /** roughness at raw / fully cooked */
  roughness: [number, number];
  /** brownness added per second per unit of heat */
  cookRate: number;
  /** ideal doneness band in brownness units */
  ideal: [number, number];
  /** 0..1 — how much a fat drip over this item is likely to flare */
  flareRisk: number;
  /** 0..1 — drives sizzle loudness and smoke density */
  fat: number;
  /** fraction of size lost at full cook */
  shrink: number;
  /** radians of curl / warp at full cook */
  curl: number;
  /** ticket payout before quality scaling */
  price: number;
  /** shown on the how-to / ticket tooltips */
  note: string;
  /** automatic flip side naming */
  sides: [string, string];
}

const def = (f: FoodDef) => f;

export const FOODS: Record<FoodId, FoodDef> = {
  patty: def({
    id: 'patty',
    name: 'Beef Patty',
    short: 'Patty',
    shape: 'patty',
    w: 0.23,
    h: 0.04,
    d: 0.23,
    rawColor: 0xd98a86,
    cookColor: 0x7a4327,
    charColor: 0x221411,
    roughness: [0.74, 0.36],
    cookRate: 0.052,
    ideal: [0.48, 0.6],
    flareRisk: 0.9,
    fat: 0.9,
    shrink: 0.13,
    curl: 0.06,
    price: 12,
    note: 'Fatty and forgiving. Drips hard — expect flare-ups.',
    sides: ['A', 'B'],
  }),
  steak: def({
    id: 'steak',
    name: 'Ribeye Steak',
    short: 'Steak',
    shape: 'slab',
    w: 0.27,
    h: 0.045,
    d: 0.17,
    rawColor: 0xc4564f,
    cookColor: 0x5e2b1d,
    charColor: 0x1b1110,
    roughness: [0.66, 0.3],
    cookRate: 0.044,
    ideal: [0.35, 0.46],
    flareRisk: 0.65,
    fat: 0.72,
    shrink: 0.08,
    curl: 0.04,
    price: 19,
    note: 'The money cut. Medium rare or the customer scowls.',
    sides: ['A', 'B'],
  }),
  chicken: def({
    id: 'chicken',
    name: 'Chicken Breast',
    short: 'Chicken',
    shape: 'slab',
    w: 0.24,
    h: 0.055,
    d: 0.16,
    rawColor: 0xf0c3ab,
    cookColor: 0xa9703a,
    charColor: 0x2a1a11,
    roughness: [0.78, 0.42],
    cookRate: 0.045,
    ideal: [0.8, 0.94],
    flareRisk: 0.3,
    fat: 0.28,
    shrink: 0.17,
    curl: 0.12,
    price: 14,
    note: 'Low fat, long cook. Must reach well done — no pink.',
    sides: ['A', 'B'],
  }),
  hotdog: def({
    id: 'hotdog',
    name: 'Hot Dog',
    short: 'Dog',
    shape: 'cylinder',
    w: 0.28,
    h: 0.058,
    d: 0.058,
    rawColor: 0xd37b6d,
    cookColor: 0x91422c,
    charColor: 0x201310,
    roughness: [0.6, 0.32],
    cookRate: 0.082,
    ideal: [0.48, 0.6],
    flareRisk: 0.55,
    fat: 0.66,
    shrink: 0.04,
    curl: 0.2,
    price: 9,
    note: 'Cooks fast and curls. Keep rolling it with the tongs.',
    sides: ['A', 'B'],
  }),
  bacon: def({
    id: 'bacon',
    name: 'Bacon Strips',
    short: 'Bacon',
    shape: 'slab',
    w: 0.25,
    h: 0.016,
    d: 0.09,
    rawColor: 0xdc9a93,
    cookColor: 0x7c2f1e,
    charColor: 0x1a0e0a,
    roughness: [0.52, 0.26],
    cookRate: 0.072,
    ideal: [0.63, 0.77],
    flareRisk: 1,
    fat: 1,
    shrink: 0.12,
    curl: 0.4,
    price: 11,
    note: 'Maximum flare risk. Crisp it, do not cremate it.',
    sides: ['A', 'B'],
  }),
  corn: def({
    id: 'corn',
    name: 'Corn Cob',
    short: 'Corn',
    shape: 'cob',
    w: 0.27,
    h: 0.072,
    d: 0.072,
    rawColor: 0xf0d98a,
    cookColor: 0xdca62f,
    charColor: 0x3a2410,
    roughness: [0.62, 0.44],
    cookRate: 0.05,
    ideal: [0.34, 0.46],
    flareRisk: 0.15,
    fat: 0.2,
    shrink: 0.03,
    curl: 0,
    price: 10,
    note: 'Slow and steady. Rolling gives you even charred spots.',
    sides: ['A', 'B'],
  }),
  skewerVeg: def({
    id: 'skewerVeg',
    name: 'Pepper & Onion Skewer',
    short: 'Veg Skewer',
    shape: 'skewerVeg',
    w: 0.29,
    h: 0.075,
    d: 0.08,
    rawColor: 0xcf5138,
    cookColor: 0x8f3a23,
    charColor: 0x1d120c,
    roughness: [0.55, 0.34],
    cookRate: 0.056,
    ideal: [0.48, 0.6],
    flareRisk: 0.25,
    fat: 0.15,
    shrink: 0.07,
    curl: 0.03,
    price: 13,
    note: 'Sweet peppers and onion. Char the edges, keep them crisp.',
    sides: ['A', 'B'],
  }),
  skewerShrimp: def({
    id: 'skewerShrimp',
    name: 'Shrimp Skewer',
    short: 'Shrimp',
    shape: 'skewerShrimp',
    w: 0.28,
    h: 0.07,
    d: 0.075,
    rawColor: 0xd9a893,
    cookColor: 0xf0754a,
    charColor: 0x301611,
    roughness: [0.5, 0.28],
    cookRate: 0.095,
    ideal: [0.35, 0.46],
    flareRisk: 0.25,
    fat: 0.18,
    shrink: 0.12,
    curl: 0.3,
    price: 17,
    note: 'Blink and they are rubber. Fast cook, tight window.',
    sides: ['A', 'B'],
  }),
  mushroom: def({
    id: 'mushroom',
    name: 'Portobello Cap',
    short: 'Mushroom',
    shape: 'cap',
    w: 0.21,
    h: 0.062,
    d: 0.21,
    rawColor: 0xcbb79a,
    cookColor: 0x6d4a2f,
    charColor: 0x221510,
    roughness: [0.72, 0.38],
    cookRate: 0.052,
    ideal: [0.48, 0.61],
    flareRisk: 0.2,
    fat: 0.22,
    shrink: 0.15,
    curl: 0.14,
    price: 12,
    note: 'Soaks up smoke. Shrinks and darkens dramatically.',
    sides: ['Gill', 'Cap'],
  }),
  halloumi: def({
    id: 'halloumi',
    name: 'Halloumi Slice',
    short: 'Halloumi',
    shape: 'slab',
    w: 0.21,
    h: 0.036,
    d: 0.14,
    rawColor: 0xf3ecd8,
    cookColor: 0xdaa95f,
    charColor: 0x4a2c14,
    roughness: [0.6, 0.3],
    cookRate: 0.05,
    ideal: [0.35, 0.46],
    flareRisk: 0.2,
    fat: 0.55,
    shrink: 0.05,
    curl: 0.02,
    price: 13,
    note: 'Squeaky cheese. It will not melt — it just golds.',
    sides: ['A', 'B'],
  }),
  pineapple: def({
    id: 'pineapple',
    name: 'Pineapple Ring',
    short: 'Pineapple',
    shape: 'patty',
    w: 0.19,
    h: 0.03,
    d: 0.19,
    rawColor: 0xf2d05a,
    cookColor: 0xc98a26,
    charColor: 0x3a210c,
    roughness: [0.42, 0.28],
    cookRate: 0.062,
    ideal: [0.34, 0.46],
    flareRisk: 0.3,
    fat: 0.12,
    shrink: 0.06,
    curl: 0.05,
    price: 11,
    note: 'Sugar caramelises fast. Pull it before it blackens.',
    sides: ['A', 'B'],
  }),
  marshmallow: def({
    id: 'marshmallow',
    name: 'Marshmallow',
    short: 'Mallow',
    shape: 'puff',
    w: 0.11,
    h: 0.11,
    d: 0.11,
    rawColor: 0xf7f1e6,
    cookColor: 0xd8a25a,
    charColor: 0x3a1e0c,
    roughness: [0.82, 0.5],
    cookRate: 0.115,
    ideal: [0.63, 0.77],
    flareRisk: 0.35,
    fat: 0.18,
    shrink: 0.02,
    curl: 0.12,
    price: 8,
    note: 'Puffs, slumps, then ignites. A ten second window.',
    sides: ['A', 'B'],
  }),
};

export const FOOD_ORDER: FoodId[] = [
  'patty',
  'steak',
  'chicken',
  'hotdog',
  'bacon',
  'corn',
  'skewerVeg',
  'skewerShrimp',
  'mushroom',
  'halloumi',
  'pineapple',
  'marshmallow',
];

export const FOOD_LIST: FoodDef[] = FOOD_ORDER.map((id) => FOODS[id]);

export interface DonenessStage {
  label: string;
  min: number;
  color: string;
}

/** Ordered doneness stages. `min` is the lower edge in brownness units. */
export const DONENESS: DonenessStage[] = [
  { label: 'Raw', min: 0, color: '#e6b98f' },
  { label: 'Rare', min: 0.19, color: '#e07050' },
  { label: 'Med Rare', min: 0.33, color: '#d8603f' },
  { label: 'Medium', min: 0.47, color: '#b4583a' },
  { label: 'Med Well', min: 0.62, color: '#94502f' },
  { label: 'Well Done', min: 0.79, color: '#77502f' },
  { label: 'Burnt', min: 1.0, color: '#3b2a22' },
];

export function stageIndex(brownness: number): number {
  let idx = 0;
  for (let i = 0; i < DONENESS.length; i++) if (brownness >= DONENESS[i].min) idx = i;
  return idx;
}

export function stageLabel(brownness: number): string {
  return DONENESS[stageIndex(brownness)].label;
}

export function stageColor(brownness: number): string {
  return DONENESS[stageIndex(brownness)].color;
}

export function idealStage(def_: FoodDef): string {
  return stageLabel((def_.ideal[0] + def_.ideal[1]) / 2);
}

/** Angle in degrees for the doneness dial: -118° (raw) .. +118° (burnt). */
export function donenessAngle(brownness: number): number {
  const t = Math.max(0, Math.min(1.08, brownness)) / 1.08;
  return -118 + t * 236;
}
