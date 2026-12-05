/**
 * The ticket rail and scoring. A round is five tickets; each wants a specific
 * food at a specific doneness. Quality is graded on distance from the target
 * plus how uneven the two cooked faces are.
 */
import { FOODS, FOOD_LIST, stageLabel, type FoodDef, type FoodId } from '../food/foods';
import type { FoodItem } from '../food/FoodItem';

export interface Ticket {
  id: number;
  food: FoodDef;
  target: number;
  label: string;
  limit: number;
  remaining: number;
  state: 'open' | 'served' | 'expired' | 'rejected';
  quality: number;
}

export interface ServeResult {
  ticket: Ticket | null;
  quality: number;
  perfect: boolean;
  points: number;
  combo: number;
  multiplier: number;
  tips: number;
  burnt: boolean;
  seasoned: boolean;
  reason: 'ok' | 'burnt' | 'no-ticket';
}

export interface RoundSummary {
  score: number;
  tips: number;
  bestCombo: number;
  accuracy: number;
  stars: number;
  served: number;
  expired: number;
  burnt: number;
  avgQuality: number;
  rating: string;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class OrderBoard {
  tickets: Ticket[] = [];
  totalTickets = 5;
  resolved = 0;
  servedCount = 0;
  expiredCount = 0;
  burntCount = 0;
  perfectCount = 0;
  qualitySum = 0;
  combo = 0;
  bestCombo = 0;
  score = 0;
  tips = 0;
  lastServedLabel = '';
  private nextId = 1;
  private ticketSeq = 0;
  private spawnIn = 0;
  private pool: FoodDef[] = [];
  /** orders still queued to land on the rail this shift */
  arrivalsLeft = 0;
  /** set for one frame when a new ticket lands */
  justArrived = false;

  startRound(): void {
    this.tickets = [];
    this.totalTickets = 5;
    this.resolved = 0;
    this.servedCount = 0;
    this.expiredCount = 0;
    this.burntCount = 0;
    this.perfectCount = 0;
    this.qualitySum = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.score = 0;
    this.tips = 0;
    this.nextId = 1;
    this.ticketSeq = 0;

    const pool = [...FOOD_LIST];
    // deterministic-ish shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.pool = pool;
    this.arrivalsLeft = this.totalTickets - 3;
    this.spawnIn = 17;
    this.justArrived = false;
    for (let i = 0; i < 3; i++) this.tickets.push(this.buildTicket(this.takeFromPool()));
  }

  private takeFromPool(): FoodDef {
    if (!this.pool.length) this.pool = [...FOOD_LIST];
    return this.pool.splice(Math.floor(Math.random() * this.pool.length), 1)[0];
  }

  private buildTicket(def: FoodDef): Ticket {
    const target = (def.ideal[0] + def.ideal[1]) / 2;
    const seconds = (def.ideal[1] * 2) / def.cookRate + 26 + this.ticketSeq * 2;
    const limit = Math.round(clamp(seconds, 36, 88));
    this.ticketSeq++;
    return {
      id: this.nextId++,
      food: def,
      target,
      label: stageLabel(target),
      limit,
      remaining: limit,
      state: 'open',
      quality: 0,
    };
  }

  /** returns tickets that expired this frame */
  tick(dt: number): Ticket[] {
    this.justArrived = false;
    if (this.arrivalsLeft > 0 && !this.finished) {
      this.spawnIn -= dt;
      if (this.spawnIn <= 0) {
        this.tickets.push(this.buildTicket(this.takeFromPool()));
        this.arrivalsLeft--;
        this.spawnIn = 20 + Math.random() * 9;
        this.justArrived = true;
      }
    }
    const expired: Ticket[] = [];
    for (const t of this.tickets) {
      if (t.state !== 'open') continue;
      t.remaining -= dt;
      if (t.remaining <= 0) {
        t.remaining = 0;
        t.state = 'expired';
        this.resolved++;
        this.expiredCount++;
        this.combo = 0;
        expired.push(t);
      }
    }
    return expired;
  }

  /** grade an item against the ticket for its food */
  serve(item: FoodItem): ServeResult {
    const ticket = this.tickets.find((t) => t.state === 'open' && t.food.id === (item.def.id as FoodId));
    if (!ticket) {
      return {
        ticket: null,
        quality: 0,
        perfect: false,
        points: 0,
        combo: this.combo,
        multiplier: 1,
        tips: 0,
        burnt: false,
        seasoned: item.seasoned > 0,
        reason: 'no-ticket',
      };
    }

    const burnt = item.maxSide >= 1.0;
    const band = (ticket.food.ideal[1] - ticket.food.ideal[0]) / 2;
    const dist = Math.abs(item.brownness - ticket.target);
    let quality = 1 - Math.pow(clamp(dist / (band * 2.15), 0, 1), 1.3);
    quality *= 1 - clamp((item.unevenness - 0.1) * 1.7, 0, 0.45);
    if (burnt) quality = 0;
    if (item.brownness < 0.14) quality *= 0.35;
    quality = clamp(quality, 0, 1);

    const perfect = quality >= 0.84 && item.unevenness <= 0.12 && !burnt;
    const multiplier = 1 + Math.min(2, this.combo * 0.25);
    const base = burnt ? 0 : Math.round(ticket.food.price * 9 * quality);
    const speed = burnt ? 0 : Math.round(38 * (ticket.remaining / ticket.limit) * (quality > 0.35 ? 1 : 0.4));
    const seasonBonus = !burnt && item.seasoned > 0 ? 22 : 0;
    const points = Math.round((base + speed + seasonBonus) * multiplier * (burnt ? 0 : 1));
    const tips = burnt ? 0 : Math.round(points * 0.12);
    const wasCombo = this.combo;

    ticket.state = burnt ? 'rejected' : 'served';
    ticket.quality = quality;
    this.resolved++;
    this.qualitySum += quality;

    if (burnt) {
      this.burntCount++;
      this.combo = 0;
    } else {
      this.servedCount++;
      this.score += points;
      this.tips += tips;
      if (perfect) {
        this.perfectCount++;
        this.combo++;
      } else if (quality >= 0.5) {
        this.combo++;
      } else {
        this.combo = 0;
      }
      this.bestCombo = Math.max(this.bestCombo, this.combo);
    }

    this.lastServedLabel = ticket.label;

    return {
      ticket,
      quality,
      perfect,
      points,
      combo: this.combo,
      multiplier: burnt ? 1 : 1 + Math.min(2, wasCombo * 0.25),
      tips,
      burnt,
      seasoned: item.seasoned > 0,
      reason: burnt ? 'burnt' : 'ok',
    };
  }

  get finished(): boolean {
    return this.resolved >= this.totalTickets;
  }

  get summary(): RoundSummary {
    const avgQuality = this.resolved > 0 ? this.qualitySum / this.resolved : 0;
    const accuracy =
      this.resolved > 0 ? (this.perfectCount + (this.resolved - this.perfectCount) * 0.35) / this.resolved : 0;
    let stars = 1;
    if (avgQuality >= 0.82 && this.expiredCount === 0) stars = 3;
    else if (avgQuality >= 0.62) stars = 2;

    let rating = 'Burnt offerings. The neighbours are being polite.';
    if (stars === 3) rating = 'Backyard legend. The whole block smells incredible.';
    else if (stars === 2) rating = 'Solid shift. A few orders slipped, the grill stayed hot.';

    return {
      score: this.score,
      tips: this.tips,
      bestCombo: this.bestCombo,
      accuracy,
      stars,
      served: this.servedCount,
      expired: this.expiredCount,
      burnt: this.burntCount,
      avgQuality,
      rating,
    };
  }

  ticketFor(foodId: FoodId): Ticket | undefined {
    return this.tickets.find((t) => t.state === 'open' && t.food.id === foodId);
  }

  /** ideal doneness band for the on-screen gauge, from the open ticket */
  targetBand(foodId: FoodId): [number, number] | null {
    const def = FOODS[foodId];
    return def.ideal;
  }
}
