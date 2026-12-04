// محرك صوت مولَّد بالكامل عبر Web Audio — بدون ملفات صوت خارجية.
// صوت المحرك: موجتان ناعمتان + مرشح تمرير منخفض + اهتزاز خفيف، ودرجة الصوت تتبع السرعة.

type Ctx = AudioContext;

export class GameAudio {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private engine: {
    low: OscillatorNode;
    high: OscillatorNode;
    lfo: OscillatorNode;
    filter: BiquadFilterNode;
    gain: GainNode;
  } | null = null;
  muted = false;

  /** يُستدعى من لمسة المستخدم لفتح الصوت على iOS. */
  async unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      // مخزن ضوضاء لأصوات الاصطدام والانزلاق
      const length = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      // نغمة صامتة قصيرة لتفعيل الصوت في Safari
      const silent = this.ctx.createBufferSource();
      silent.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      silent.connect(this.ctx.destination);
      silent.start();
    }
    if (this.ctx.state === "suspended") {
      try { await this.ctx.resume(); } catch { /* تجاهل */ }
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
  }

  private get ready() {
    return !!this.ctx && !!this.master && this.ctx.state === "running" && !this.muted;
  }

  startEngine() {
    if (!this.ctx || !this.master || this.engine) return;
    const ctx = this.ctx;
    const low = ctx.createOscillator();
    const high = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const highGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    low.type = "triangle";
    low.frequency.value = 58;
    high.type = "sawtooth";
    high.frequency.value = 116;
    highGain.gain.value = 0.22;
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 2.2;
    lfo.type = "sine";
    lfo.frequency.value = 11;
    lfoGain.gain.value = 0.012;
    gain.gain.value = 0;

    low.connect(filter);
    high.connect(highGain).connect(filter);
    filter.connect(gain).connect(this.master);
    lfo.connect(lfoGain).connect(gain.gain);

    low.start();
    high.start();
    lfo.start();
    gain.gain.setTargetAtTime(0.045, ctx.currentTime, 0.25);
    this.engine = { low, high, lfo, filter, gain };
  }

  /** نسبة السرعة: 1 عادي، أكبر = أسرع. */
  setEngineSpeed(ratio: number, boosting = false) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const base = 52 + ratio * 26 + (boosting ? 30 : 0);
    this.engine.low.frequency.setTargetAtTime(base, t, 0.18);
    this.engine.high.frequency.setTargetAtTime(base * 2.01, t, 0.18);
    this.engine.filter.frequency.setTargetAtTime(360 + ratio * 260 + (boosting ? 900 : 0), t, 0.2);
    this.engine.lfo.frequency.setTargetAtTime(9 + ratio * 5, t, 0.3);
  }

  pauseEngine(paused: boolean) {
    if (!this.ctx || !this.engine) return;
    this.engine.gain.gain.setTargetAtTime(paused ? 0 : 0.045, this.ctx.currentTime, 0.08);
  }

  stopEngine() {
    if (!this.ctx || !this.engine) return;
    const { low, high, lfo, gain } = this.engine;
    const t = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0, t, 0.06);
    for (const osc of [low, high, lfo]) {
      try { osc.stop(t + 0.3); } catch { /* سبق إيقافه */ }
    }
    this.engine = null;
  }

  private tone(freq: number, start: number, duration: number, volume: number, type: OscillatorType = "sine", endFreq?: number) {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noiseBurst(start: number, duration: number, volume: number, filterType: BiquadFilterType, from: number, to: number) {
    if (!this.ctx || !this.master || !this.noise) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(start, Math.random() * 0.5, duration + 0.05);
  }

  /** انزلاق خفيف عند تبديل المسار. */
  swoosh() {
    if (!this.ready || !this.ctx) return;
    this.noiseBurst(this.ctx.currentTime, 0.16, 0.06, "bandpass", 900, 2600);
  }

  bump() {
    if (!this.ready || !this.ctx) return;
    this.tone(140, this.ctx.currentTime, 0.07, 0.03, "triangle", 110);
  }

  /** رنين جرس لطيف عند التقاط نجمة. */
  star() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(1046.5, t, 0.16, 0.07, "sine");
    this.tone(1568, t + 0.06, 0.22, 0.05, "sine");
    this.tone(2093, t + 0.06, 0.18, 0.015, "triangle");
  }

  /** أربيجيو صاعد عند التقاط قوة خاصة. */
  power() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, t + i * 0.06, 0.18, 0.06, "triangle"));
  }

  nitro() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.6, 0.1, "bandpass", 400, 3200);
    this.tone(180, t, 0.5, 0.05, "sawtooth", 520);
  }

  shieldBreak() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(1400, t, 0.25, 0.05, "square", 500);
    this.noiseBurst(t, 0.3, 0.08, "highpass", 3000, 1200);
  }

  pass() {
    if (!this.ready || !this.ctx) return;
    this.tone(740, this.ctx.currentTime, 0.07, 0.018, "sine");
  }

  nearMiss() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.22, 0.05, "bandpass", 2400, 700);
  }

  /** صدمة: ضربة منخفضة + ضوضاء متلاشية. */
  crash() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(160, t, 0.45, 0.16, "triangle", 40);
    this.noiseBurst(t, 0.55, 0.22, "lowpass", 2400, 160);
    this.tone(90, t + 0.05, 0.35, 0.08, "sine", 35);
  }

  /** نغمة احتفال عند دخول عالم جديد. */
  fanfare() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, t + i * 0.09, 0.26, 0.05, "triangle"));
    this.tone(1046.5, t + 0.36, 0.5, 0.05, "sine");
  }

  /** صرير انزلاق على بقعة زيت. */
  oil() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.32, 0.06, "bandpass", 1700, 480);
    this.tone(640, t, 0.26, 0.035, "sawtooth", 170);
  }

  pothole() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(96, t, 0.16, 0.07, "triangle", 42);
    this.noiseBurst(t, 0.18, 0.08, "lowpass", 420, 110);
  }

  splash() {
    if (!this.ready || !this.ctx) return;
    this.noiseBurst(this.ctx.currentTime, 0.26, 0.06, "highpass", 900, 2200);
  }

  /** نغمة صاعدة، حدّتها تتبع مستوى الكومبو. */
  comboUp(level: number) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 620 * 1.12 ** (Math.min(Math.max(level, 1), 5) - 1);
    this.tone(base, t, 0.12, 0.045, "sine");
    this.tone(base * 1.26, t + 0.06, 0.16, 0.04, "triangle");
  }

  warning() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(784, t, 0.13, 0.045, "square");
    this.tone(523, t + 0.15, 0.18, 0.045, "square");
  }

  slowmo() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.38, 0.045, "lowpass", 1500, 220);
    this.tone(440, t, 0.34, 0.03, "sine", 150);
  }

  /** انطلاق من المنحدر: صفير صاعد. */
  jump() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(260, t, 0.32, 0.05, "triangle", 760);
    this.noiseBurst(t, 0.3, 0.035, "bandpass", 600, 2400);
  }

  land(perfect: boolean) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(120, t, 0.14, 0.08, "triangle", 60);
    this.noiseBurst(t, 0.12, 0.05, "lowpass", 700, 160);
    if (perfect) [784, 1046.5, 1318.5].forEach((f, i) => this.tone(f, t + 0.05 + i * 0.06, 0.16, 0.04, "sine"));
  }

  stunt() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.22, 0.04, "bandpass", 2400, 700);
    this.tone(900, t, 0.18, 0.03, "sine", 1500);
  }

  fuel() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    [330, 440, 554, 660].forEach((f, i) => this.tone(f, t + i * 0.045, 0.1, 0.04, "square"));
  }

  lowFuel() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(980, t, 0.08, 0.03, "square");
    this.tone(980, t + 0.14, 0.08, 0.03, "square");
  }

  boost() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(140, t, 0.7, 0.06, "sawtooth", 680);
    this.noiseBurst(t, 0.7, 0.05, "bandpass", 500, 3000);
  }

  boostReady() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(1046.5, t, 0.1, 0.04, "triangle");
    this.tone(1568, t + 0.08, 0.16, 0.04, "triangle");
  }

  /** صفارة شرطة قصيرة (تُكرر من الحلقة). */
  siren() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(700, t, 0.45, 0.025, "square", 1050);
    this.tone(1050, t + 0.45, 0.45, 0.025, "square", 700);
  }

  horn() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(155, t, 0.55, 0.06, "sawtooth");
    this.tone(196, t, 0.55, 0.05, "sawtooth");
  }

  crate() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(200, t, 0.12, 0.06, "triangle", 90);
    this.noiseBurst(t, 0.14, 0.06, "lowpass", 900, 200);
  }

  bossWin() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone(f, t + i * 0.08, 0.3, 0.05, "triangle"));
  }

  click() {
    if (!this.ready || !this.ctx) return;
    this.tone(660, this.ctx.currentTime, 0.06, 0.04, "sine");
  }

  coinSpend() {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(880, t, 0.08, 0.05, "square");
    this.tone(1320, t + 0.07, 0.18, 0.05, "square");
  }

  close() {
    this.stopEngine();
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
