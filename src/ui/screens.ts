/** Title / how-to / pause / scorecard overlays. */
import { SVG_ICONS } from './icons';
import type { RoundSummary } from '../systems/orders';

export interface ScreenCb {
  onPlay: () => void;
  onPlayMobile: () => void;
  onHowTo: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onHowToBack: () => void;
  onMute: () => void;
}

export class Screens {
  private overlay: HTMLElement;
  private sheet: HTMLElement;
  private cb: ScreenCb;
  current: 'none' | 'title' | 'howto' | 'pause' | 'scorecard' = 'none';

  constructor(root: HTMLElement, cb: ScreenCb) {
    this.cb = cb;
    const el = document.createElement('div');
    el.className = 'overlay';
    el.id = 'screen';
    el.innerHTML = '<div class="sheet" id="sheet"></div>';
    root.appendChild(el);
    this.overlay = el;
    this.sheet = el.querySelector('#sheet') as HTMLElement;
  }

  hide(): void {
    this.overlay.classList.remove('show');
    this.current = 'none';
  }

  private open(which: Screens['current'], html: string): void {
    this.current = which;
    this.sheet.innerHTML = html;
    this.overlay.classList.add('show');
    requestAnimationFrame(() => {
      const focusable = this.sheet.querySelector('button') as HTMLButtonElement | null;
      focusable?.focus({ preventScroll: true });
    });
  }

  private static isPhone(): boolean {
    return window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 620;
  }

  showTitle(best: number): void {
    const phone = Screens.isPhone();
    this.open(
      'title',
      `
      <div class="kicker">Charcoal · Dusk · Dinner rush</div>
      <h1 class="display">Grill<span>Master</span></h1>
      <p class="lede">A hot grate, a rail full of tickets and five hungry customers.
      Cook it, flip it, season it — and do not send out a hockey puck.</p>
      <button class="btn" id="playBtn">${phone ? 'Play on this phone' : 'Fire up the grill'}</button>
      ${phone ? '<p class="phone-note">Best in landscape — turn your phone sideways</p>' : ''}
      <div class="btn-row">
        <button class="btn ghost" id="howBtn">How to play</button>
      </div>
      <div class="best-line">Best shift <b>${best > 0 ? best.toLocaleString() : '—'}</b></div>`,
    );
    (this.sheet.querySelector('#playBtn') as HTMLElement).addEventListener('click', () =>
      phone ? this.cb.onPlayMobile() : this.cb.onPlay(),
    );
    (this.sheet.querySelector('#howBtn') as HTMLElement).addEventListener('click', () => this.cb.onHowTo());
  }

  showHowTo(firstRun: boolean): void {
    this.open(
      'howto',
      `
      <div class="kicker">${firstRun ? 'Read this once' : 'The basics'}</div>
      <h2 class="display" style="font-size:clamp(28px,6vw,42px)">How to<span>cook</span></h2>
      <div class="steps">
        <div class="step"><div class="n">1</div><p><b>Grab raw food</b> from the prep board on the left. Tap it, or click and hold.</p></div>
        <div class="step"><div class="n">2</div><p><b>Lay it on the grate.</b> The middle is the hot zone, the edges are cooler. Tap the grate to set it down.</p></div>
        <div class="step"><div class="n">3</div><p><b>Flip</b> when the needle reaches the green band — each face cooks separately, so late flips score badly.</p></div>
        <div class="step"><div class="n">4</div><p><b>Season</b> with salt &amp; pepper for a bonus, and <b>spray water</b> to kill flare-ups before they char the food.</p></div>
        <div class="step"><div class="n">5</div><p><b>Serve</b> the finished item onto the plate stack on the right, matching the ticket's doneness.</p></div>
      </div>
      <div class="legend">
        <span><i style="background:#e07050"></i>Raw</span>
        <span><i style="background:#b4583a"></i>Medium</span>
        <span><i style="background:#77502f"></i>Well done</span>
        <span><i style="background:#3b2a22"></i>Burnt</span>
      </div>
      <div class="btn-row">
        <button class="btn" id="goBtn">${firstRun ? 'Light the coals' : 'Back'}</button>
      </div>
      <p class="lede" style="font-size:12px;margin-top:14px">${Screens.isPhone() ? 'Tap a raw ingredient, tap the grate to set it down, then use Flip, Season and Serve. Turn your phone sideways for the full grill.' : 'Desktop: 1 spray · 2 season · 3 flip · 4 serve · right-click flips · drag the background to look around. Touch: tap, drag, and use the buttons.'}</p>`,
    );
    (this.sheet.querySelector('#goBtn') as HTMLElement).addEventListener('click', () => {
      if (firstRun) this.cb.onPlay();
      else this.cb.onHowToBack();
    });
  }

  showPause(muted: boolean): void {
    this.open(
      'pause',
      `
      <div class="kicker">Grill on standby</div>
      <h2 class="display" style="font-size:clamp(30px,7vw,48px)">Paused</h2>
      <p class="lede">The coals will wait. The customers will not.</p>
      <div class="btn-row">
        <button class="btn" id="resumeBtn">Back to the grill</button>
        <button class="btn ghost" id="restartBtn">Restart shift</button>
      </div>
      <div class="btn-row">
        <button class="btn ghost" id="howBtn">How to play</button>
        <button class="btn ghost" id="muteBtn">${muted ? 'Sound: off' : 'Sound: on'}</button>
        <button class="btn ghost" id="quitBtn">Title screen</button>
      </div>`,
    );
    (this.sheet.querySelector('#resumeBtn') as HTMLElement).addEventListener('click', () => this.cb.onResume());
    (this.sheet.querySelector('#restartBtn') as HTMLElement).addEventListener('click', () => this.cb.onRestart());
    (this.sheet.querySelector('#howBtn') as HTMLElement).addEventListener('click', () => this.cb.onHowTo());
    (this.sheet.querySelector('#muteBtn') as HTMLElement).addEventListener('click', () => this.cb.onMute());
    (this.sheet.querySelector('#quitBtn') as HTMLElement).addEventListener('click', () => this.cb.onQuit());
  }

  showScorecard(s: RoundSummary, best: number, isBest: boolean): void {
    const star = (on: boolean) => `<span class="${on ? 'lit' : 'dim'}">${SVG_ICONS.star}</span>`;
    this.open(
      'scorecard',
      `
      <div class="kicker">Shift complete</div>
      <h2 class="display" style="font-size:clamp(30px,6.5vw,46px)">Last order<span>served</span></h2>
      <div class="stars">${star(s.stars >= 1)}${star(s.stars >= 2)}${star(s.stars >= 3)}</div>
      <div class="score-grid">
        <div class="score-cell"><b>${s.score.toLocaleString()}</b><span>Score${isBest ? '<span class="new-best">BEST</span>' : ''}</span></div>
        <div class="score-cell"><b>${Math.round(s.accuracy * 100)}%</b><span>Accuracy</span></div>
        <div class="score-cell"><b>x${s.bestCombo}</b><span>Best combo</span></div>
        <div class="score-cell"><b>$${s.tips}</b><span>Tips</span></div>
      </div>
      <p class="rating-line">${s.rating}<br />
        <span style="color:#8e8676">${s.served} served · ${s.expired} missed · ${s.burnt} burnt · best ${best.toLocaleString()}</span>
      </p>
      <div class="btn-row">
        <button class="btn" id="againBtn">Grill another round</button>
        <button class="btn ghost" id="titleBtn">Title screen</button>
      </div>`,
    );
    (this.sheet.querySelector('#againBtn') as HTMLElement).addEventListener('click', () => this.cb.onRestart());
    (this.sheet.querySelector('#titleBtn') as HTMLElement).addEventListener('click', () => this.cb.onQuit());
  }
}
