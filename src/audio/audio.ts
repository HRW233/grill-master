/**
 * Fully procedural WebAudio: layered sizzle, flare whooshes, tongs clinks,
 * water hiss, seasoning sprinkle, crickets and distant chatter.
 * Nothing is created until the first user gesture.
 */

type Ctx = AudioContext;

export class AudioEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private sizzleGain: GainNode | null = null;
  private sizzleHigh: GainNode | null = null;
  private crackleTimer: number | null = null;
  private cricketTimer: number | null = null;
  private ambientOn = false;
  muted = false;
  started = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('grillmaster.muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  init(): void {
    if (this.started) {
      void this.ctx?.resume();
      return;
    }
    const AudioCtor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    try {
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(this.ctx.destination);

      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buf;

      this.buildSizzle();
      this.buildAmbient();
      this.started = true;
      void this.ctx.resume();
    } catch {
      this.started = false;
    }
  }

  private buildSizzle(): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 0.7;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    this.sizzleGain = ctx.createGain();
    this.sizzleGain.gain.value = 0;
    this.sizzleHigh = ctx.createGain();
    this.sizzleHigh.gain.value = 0;
    src.connect(bp).connect(this.sizzleGain).connect(this.master);
    src.connect(hp).connect(this.sizzleHigh).connect(this.master);
    src.start();
  }

  private buildAmbient(): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;

    // distant chatter: low-passed noise with a slow tremolo
    const chat = ctx.createBufferSource();
    chat.buffer = this.noise;
    chat.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const chatGain = ctx.createGain();
    chatGain.gain.value = 0.012;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.23;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.006;
    lfo.connect(lfoGain).connect(chatGain.gain);
    lfo.start();
    chat.connect(lp).connect(chatGain).connect(this.master);
    chat.start();

    // crickets: randomised chirp clusters
    const chirp = () => {
      if (!this.ctx || !this.master || this.muted) return;
      const t0 = this.ctx.currentTime;
      const base = 3600 + Math.random() * 1400;
      for (let i = 0; i < 3; i++) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = base + i * 120;
        const t = t0 + i * 0.075;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.012, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
        o.connect(g).connect(this.master);
        o.start(t);
        o.stop(t + 0.07);
      }
    };
    this.cricketTimer = window.setInterval(() => {
      if (Math.random() > 0.35) chirp();
    }, 1500);
    this.ambientOn = true;
    void this.ambientOn;
  }

  setSizzle(level: number, crackle = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sizzleGain || !this.sizzleHigh) return;
    const t = ctx.currentTime;
    const l = Math.min(1.1, Math.max(0, level));
    this.sizzleGain.gain.setTargetAtTime(l * 0.11, t, 0.12);
    this.sizzleHigh.gain.setTargetAtTime(l * 0.05 + crackle * 0.03, t, 0.08);

    if (l > 0.04 && this.crackleTimer === null) {
      this.crackleTimer = window.setInterval(() => {
        if (Math.random() < 0.55) this.pop(1200 + Math.random() * 2600, 0.06);
      }, 150);
    } else if (l <= 0.04 && this.crackleTimer !== null) {
      window.clearInterval(this.crackleTimer);
      this.crackleTimer = null;
    }
  }

  private pop(freq: number, dur: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 6;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }

  private burst(freq: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.2);
    src.stop(t + dur + 0.02);
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', slideTo?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  flip(): void {
    this.burst(1800, 1.2, 0.06, 0.28);
    this.tone(150, 0.12, 0.16, 'sine', 90);
    window.setTimeout(() => this.clink(), 60);
  }

  clink(): void {
    this.tone(2380, 0.14, 0.055, 'sine');
    this.tone(3620, 0.1, 0.03, 'sine');
  }

  spray(): void {
    this.burst(3400, 0.6, 0.5, 0.22, 'highpass');
    this.tone(900, 0.22, 0.02, 'sine', 420);
  }

  season(): void {
    this.burst(7200, 0.9, 0.16, 0.13);
    this.burst(4200, 1.4, 0.22, 0.08);
  }

  whoosh(): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const g = ctx.createGain();
    const t = ctx.currentTime;
    lp.frequency.setValueAtTime(260, t);
    lp.frequency.exponentialRampToValueAtTime(2200, t + 0.28);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.85);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 1);
  }

  drop(): void {
    this.tone(96, 0.16, 0.2, 'sine', 60);
    this.burst(700, 1.5, 0.12, 0.1);
  }

  ui(): void {
    this.tone(720, 0.07, 0.05, 'triangle', 900);
  }

  good(): void {
    this.tone(880, 0.16, 0.08, 'sine');
    window.setTimeout(() => this.tone(1320, 0.22, 0.07, 'sine'), 90);
  }

  coin(): void {
    this.tone(1180, 0.1, 0.05, 'triangle');
    window.setTimeout(() => this.tone(1560, 0.16, 0.045, 'triangle'), 70);
  }

  bad(): void {
    this.tone(240, 0.28, 0.1, 'sawtooth', 120);
  }

  expire(): void {
    this.tone(330, 0.2, 0.07, 'square', 240);
    window.setTimeout(() => this.tone(240, 0.3, 0.06, 'square', 160), 140);
  }

  star(): void {
    this.tone(660, 0.12, 0.06, 'sine');
    window.setTimeout(() => this.tone(990, 0.14, 0.06, 'sine'), 100);
    window.setTimeout(() => this.tone(1320, 0.3, 0.06, 'sine'), 200);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('grillmaster.muted', this.muted ? '1' : '0');
    } catch {
      /* ignore private-mode storage errors */
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.value = m ? 0 : 0.85;
  }

  silenceSizzle(): void {
    this.setSizzle(0, 0);
  }

  dispose(): void {
    if (this.crackleTimer !== null) window.clearInterval(this.crackleTimer);
    if (this.cricketTimer !== null) window.clearInterval(this.cricketTimer);
    void this.ctx?.close();
    this.ctx = null;
    this.started = false;
  }
}
