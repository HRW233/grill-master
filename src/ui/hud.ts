/**
 * Diegetic-ish HUD: ticket rail, grill temperature gauge, doneness dial for the
 * item under the tongs, score/combo, action buttons with cooldowns, toasts.
 */
import type { Ticket } from '../systems/orders';
import type { FoodDef } from '../food/foods';
import { DONENESS, donenessAngle, stageColor } from '../food/foods';
import { SVG_ICONS, foodIcon } from './icons';

export type Action = 'flip' | 'season' | 'spray' | 'plate' | 'rake' | 'pause' | 'mute';

export interface DialInfo {
  def: FoodDef;
  brownness: number;
  label: string;
  uneven: boolean;
  ticketLabel: string | null;
  hint: string;
}

export interface HudInfo {
  score: number;
  combo: number;
  temp: number;
  heatLabel: string;
  dial: DialInfo | null;
  tickets: Ticket[];
  cooldowns: { spray: number; season: number; plate: number; rake: number };
  hint: string | null;
}

const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};

const arcPath = (cx: number, cy: number, r: number, a0: number, a1: number): string => {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

function ticks(cx: number, cy: number, r: number, from: number, to: number, count: number): string {
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * i) / (count - 1);
    const [x0, y0] = polar(cx, cy, r, a);
    const [x1, y1] = polar(cx, cy, r - 4, a);
    out += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="rgba(242,226,196,0.35)" stroke-width="1" />`;
  }
  return out;
}

export class HUD {
  readonly root: HTMLElement;
  private rail: HTMLElement;
  private scoreEl: HTMLElement;
  private toasts: HTMLElement;
  private comboEl: HTMLElement;
  private hintEl: HTMLElement;
  private tempNeedle: Element;
  private tempLabel: HTMLElement;
  private dial: HTMLElement;
  private dialName: HTMLElement;
  private dialVal: HTMLElement;
  private dialHint: HTMLElement;
  private dialTarget: HTMLElement;
  private dialNeedle: Element;
  private dialBand: Element;
  private muteBtn: HTMLButtonElement;
  private buttons: Record<string, HTMLButtonElement> = {};
  private ticketSig = '';
  private ticketNodes = new Map<number, { el: HTMLElement; time: HTMLElement; p: number }>();

  constructor(root: HTMLElement, cb: (a: Action) => void) {
    this.root = root;

    const tempGauge = `
      <svg class="temp-gauge" viewBox="0 0 104 66" aria-label="Grill temperature">
        <defs>
          <linearGradient id="tg" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stop-color="#4c7fb8" />
            <stop offset="0.55" stop-color="#e0a03c" />
            <stop offset="1" stop-color="#ff5a1f" />
          </linearGradient>
        </defs>
        <path d="${arcPath(52, 54, 40, -110, 110)}" stroke="rgba(0,0,0,0.5)" stroke-width="10" fill="none" stroke-linecap="round" />
        <path d="${arcPath(52, 54, 40, -110, 110)}" stroke="url(#tg)" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.9" />
        ${ticks(52, 54, 40, -110, 110, 9)}
        <g id="tempNeedle" transform="rotate(-110 52 54)">
          <line x1="52" y1="54" x2="52" y2="23" stroke="#ffe1b0" stroke-width="2.4" stroke-linecap="round" />
          <circle cx="52" cy="54" r="3.4" fill="#ffb15c" />
        </g>
        <text x="52" y="64" text-anchor="middle" font-size="7" letter-spacing="1.4" fill="#c9baa2" id="tempLabel">HOT</text>
      </svg>`;

    const dial = `
      <div class="dial-head">
        <span class="dial-name" id="dialName">Patty</span>
        <span class="dial-val" id="dialVal">Raw</span>
      </div>
      <svg viewBox="0 0 186 52" aria-label="Doneness">
        <path d="${arcPath(93, 46, 36, -118, 118)}" stroke="rgba(255,255,255,0.09)" stroke-width="9" fill="none" stroke-linecap="round" />
        <path d="${arcPath(93, 46, 36, -118, 118)}" stroke="#3a2a1e" stroke-width="5" fill="none" stroke-linecap="round" />
        <path id="dialBand" d="${arcPath(93, 46, 36, -20, -8)}" stroke="#8ed081" stroke-width="9" fill="none" stroke-linecap="round" opacity="0.95" />
        ${ticks(93, 46, 38, -118, 118, 13)}
        <g id="dialNeedle" transform="rotate(-118 93 46)">
          <line x1="93" y1="46" x2="93" y2="15" stroke="#ffd9a0" stroke-width="2.6" stroke-linecap="round" />
          <circle cx="93" cy="46" r="3" fill="#ff8a3d" />
        </g>
      </svg>
      <div class="dial-foot"><span id="dialHint">Flip when the needle is in the band</span><span id="dialTarget"></span></div>`;

    root.innerHTML = `
      <div id="hud">
        <div class="hud-top">
          <div class="brand">GRILL<span>MASTER</span><small>backyard edition</small></div>
          <div class="rail" id="rail" role="list" aria-label="Order tickets"></div>
          <div class="hud-right">
            <div class="stat"><b id="scoreVal">0</b><span>score</span></div>
            <button class="icon-btn" id="btnMute" aria-label="Toggle sound">${SVG_ICONS.sound}</button>
            <button class="icon-btn" id="btnPause" aria-label="Pause game">${SVG_ICONS.pause}</button>
          </div>
        </div>
        <div class="toasts" id="toasts" aria-live="polite"></div>
        <div class="combo-pop" id="comboPop"></div>
        <div class="hint" id="hint"></div>
        <div class="hud-bottom">
          <div class="gauge-wrap">
            ${tempGauge}
            <button class="chip" id="btnRake" aria-label="Rake the coals">${SVG_ICONS.rake}<span>rake</span></button>
          </div>
          <div class="dial" id="dial">${dial}</div>
          <div class="actions">
            <button class="act" data-act="flip" aria-label="Flip">${SVG_ICONS.flip}<span>Flip</span><i class="key">3</i><div class="cd"></div></button>
            <button class="act" data-act="season" aria-label="Season">${SVG_ICONS.season}<span>Season</span><i class="key">2</i><div class="cd"></div></button>
            <button class="act" data-act="spray" aria-label="Spray water">${SVG_ICONS.spray}<span>Spray</span><i class="key">1</i><div class="cd"></div></button>
            <button class="act" data-act="plate" aria-label="Plate and serve">${SVG_ICONS.plate}<span>Serve</span><i class="key">4</i><div class="cd"></div></button>
          </div>
        </div>
      </div>`;

    this.rail = root.querySelector('#rail') as HTMLElement;
    this.scoreEl = root.querySelector('#scoreVal') as HTMLElement;
    this.toasts = root.querySelector('#toasts') as HTMLElement;
    this.comboEl = root.querySelector('#comboPop') as HTMLElement;
    this.hintEl = root.querySelector('#hint') as HTMLElement;
    this.tempNeedle = root.querySelector('#tempNeedle') as Element;
    this.tempLabel = root.querySelector('#tempLabel') as HTMLElement;
    this.dial = root.querySelector('#dial') as HTMLElement;
    this.dialName = root.querySelector('#dialName') as HTMLElement;
    this.dialVal = root.querySelector('#dialVal') as HTMLElement;
    this.dialHint = root.querySelector('#dialHint') as HTMLElement;
    this.dialTarget = root.querySelector('#dialTarget') as HTMLElement;
    this.dialNeedle = root.querySelector('#dialNeedle') as Element;
    this.dialBand = root.querySelector('#dialBand') as Element;
    this.muteBtn = root.querySelector('#btnMute') as HTMLButtonElement;

    this.muteBtn.addEventListener('click', () => cb('mute'));
    (root.querySelector('#btnPause') as HTMLElement).addEventListener('click', () => cb('pause'));
    (root.querySelector('#btnRake') as HTMLElement).addEventListener('click', () => cb('rake'));

    root.querySelectorAll<HTMLButtonElement>('.act').forEach((btn) => {
      const act = btn.dataset.act as Action;
      this.buttons[act] = btn;
      btn.addEventListener('click', () => cb(act));
    });
  }

  show(on: boolean): void {
    const h = this.root.querySelector('#hud') as HTMLElement;
    h.classList.toggle('show', on);
  }

  setMuted(muted: boolean): void {
    this.muteBtn.innerHTML = muted ? SVG_ICONS.mute : SVG_ICONS.sound;
  }

  private syncTickets(tickets: Ticket[]): void {
    const sig = tickets.map((t) => t.id).join(',');
    if (sig === this.ticketSig) return;
    this.ticketSig = sig;
    this.rail.innerHTML = '';
    this.ticketNodes.clear();
    for (const t of tickets) {
      const el = document.createElement('div');
      el.className = 'ticket';
      el.setAttribute('role', 'listitem');
      el.innerHTML = `
        <div class="row">
          <img src="${foodIcon(t.food.id)}" alt="" width="26" height="26" />
          <div>
            <div class="nm">${t.food.short}</div>
            <div class="dn">${t.label}</div>
          </div>
        </div>
        <div class="tm"><span class="tleft">${Math.ceil(t.remaining)}s</span><span>$${t.food.price}</span></div>`;
      this.rail.appendChild(el);
      this.ticketNodes.set(t.id, { el, time: el.querySelector('.tleft') as HTMLElement, p: 1 });
    }
  }

  update(info: HudInfo): void {
    this.syncTickets(info.tickets);
    for (const t of info.tickets) {
      const node = this.ticketNodes.get(t.id);
      if (!node) continue;
      const p = Math.max(0, t.remaining / t.limit);
      if (Math.abs(p - node.p) > 0.004) {
        node.el.style.setProperty('--p', p.toFixed(3));
        node.p = p;
      }
      const secs = Math.max(0, Math.ceil(t.remaining));
      if (node.time.textContent !== `${secs}s`) node.time.textContent = `${secs}s`;
      node.el.classList.toggle('urgent', t.remaining / t.limit < 0.25);
      node.el.classList.toggle('done', t.state !== 'open');
    }

    this.scoreEl.textContent = info.score.toLocaleString();

    // temperature needle
    const tAngle = -110 + Math.min(1.05, info.temp / 1.1) * 220;
    this.tempNeedle.setAttribute('transform', `rotate(${tAngle.toFixed(1)} 52 54)`);
    if (this.tempLabel.textContent !== info.heatLabel) this.tempLabel.textContent = info.heatLabel;

    // doneness dial
    if (info.dial) {
      this.dial.classList.add('on');
      const d = info.dial;
      this.dialName.textContent = d.def.name;
      this.dialVal.textContent = d.label;
      this.dialVal.style.color = stageColor(d.brownness);
      const a = donenessAngle(d.brownness);
      this.dialNeedle.setAttribute('transform', `rotate(${a.toFixed(1)} 93 46)`);
      const b0 = donenessAngle(d.def.ideal[0]);
      const b1 = donenessAngle(d.def.ideal[1]);
      this.dialBand.setAttribute('d', arcPath(93, 46, 36, b0, b1));
      this.dialHint.textContent = d.hint;
      this.dialTarget.textContent = d.ticketLabel ? `ticket: ${d.ticketLabel}` : 'free cook';
    } else {
      this.dial.classList.remove('on');
    }

    for (const key of ['spray', 'season', 'plate', 'rake'] as const) {
      const btn = key === 'rake' ? (this.root.querySelector('#btnRake') as HTMLElement) : this.buttons[key];
      if (!btn) continue;
      const cd = Math.max(0, Math.min(1, info.cooldowns[key]));
      if (key === 'rake') {
        btn.classList.toggle('cooling', cd > 0);
      } else {
        const overlay = btn.querySelector('.cd') as HTMLElement | null;
        if (overlay) overlay.style.setProperty('--cd', cd.toFixed(2));
        overlay?.parentElement?.classList.toggle('hot', info.dial !== null);
      }
    }

    if (info.hint) {
      if (this.hintEl.textContent !== info.hint) this.hintEl.textContent = info.hint;
      this.hintEl.classList.add('on');
    } else {
      this.hintEl.classList.remove('on');
    }
  }

  toast(msg: string, kind: 'good' | 'bad' | 'neutral' = 'neutral'): void {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    this.toasts.appendChild(el);
    while (this.toasts.children.length > 3) this.toasts.removeChild(this.toasts.firstChild!);
    window.setTimeout(() => el.remove(), 2400);
  }

  combo(points: number, sub: string): void {
    this.comboEl.innerHTML = `+${points.toLocaleString()} <small>${sub}</small>`;
    this.comboEl.classList.remove('go');
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add('go');
  }

  flash(act: Action): void {
    const btn = this.buttons[act];
    if (!btn) return;
    btn.classList.add('hot');
    window.setTimeout(() => btn.classList.remove('hot'), 120);
  }

  /** index of the burnt end of the dial for accessibility/debug text */
  static stages = DONENESS.map((d) => d.label);
}
