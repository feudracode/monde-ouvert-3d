// Audio 100 % procédural (Web Audio) : aucun fichier à charger.
// Effets, ambiances (vent, vagues, grillons, oiseaux) et musique générative selon biome / heure.
const SURFACE = { snow: ['tundra', 'taiga', 'snow'], sand: ['desert', 'beach', 'ocean'], stone: ['mountain'] };
const surfaceOf = (b) => Object.keys(SURFACE).find((k) => SURFACE[k].includes(b)) || 'grass';
const SCALES = { day: [0, 2, 4, 7, 9], night: [0, 3, 5, 7, 10], desert: [0, 1, 4, 7, 8] };
const ROOT = { forest: 57, jungle: 55, plains: 60, taiga: 52, tundra: 50, desert: 53, mountain: 48, beach: 59, ocean: 59, snow: 48 };
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

export class Audio3D {
  constructor() { this.ctx = null; this.muted = false; this.step = 0; this.nextNote = 2; this.nextBird = 4; }

  unlock() { // à appeler depuis un geste utilisateur (clic)
    if (this.ctx) return this.ctx.resume();
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
    this.sfxG = c.createGain(); this.sfxG.gain.value = 0.7; this.sfxG.connect(this.master);
    this.musG = c.createGain(); this.musG.gain.value = 0.35; this.musG.connect(this.master);
    this.ambG = c.createGain(); this.ambG.gain.value = 1; this.ambG.connect(this.master);
    // réverbération simple pour la musique : délai avec rétroaction
    const d = c.createDelay(); d.delayTime.value = 0.42;
    const fb = c.createGain(); fb.gain.value = 0.45;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.musG);
    this.musIn = c.createGain(); this.musIn.connect(this.musG); this.musIn.connect(d);
    // bruit blanc partagé
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // ambiances en boucle : vent, vagues, grillons, drone de danger
    this.wind = this.loopNoise('bandpass', 500, 0.6);
    this.waves = this.loopNoise('lowpass', 450, 0.7);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.12; lg.gain.value = 200;
    lfo.connect(lg); lg.connect(this.waves.filter.frequency); lfo.start(); // le timbre des vagues monte et descend
    this.cricket = this.tremolo(4300, 9, 'sine');
    this.drone = this.tremolo(55, 0.4, 'sawtooth', 220);
  }

  loopNoise(type, freq, q) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(this.ambG); s.start();
    return { gain: g, filter: f };
  }

  tremolo(freq, rate, type, cutoff) { // oscillateur dont le volume pulse (grillons, drone)
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), m = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = 0; m.gain.value = 0.5;
    l.frequency.value = rate; lg.gain.value = 0.5; l.connect(lg); lg.connect(m.gain);
    o.connect(m); m.connect(g);
    if (cutoff) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; g.connect(f); f.connect(this.ambG); } else g.connect(this.ambG);
    o.start(); l.start();
    return { gain: g };
  }

  // --- briques ---------------------------------------------------------
  burst(dur, type, freq, vol, q = 1, dest = this.sfxG) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur);
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, dest = this.sfxG, attack = 0.005) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }

  sfx(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'swing':   this.burst(0.18, 'bandpass', 1800, 0.25, 0.8); break;
      case 'hit':     this.burst(0.12, 'lowpass', 900, 0.7); this.tone(140, 0.15, 'square', 0.25, 60); break;
      case 'kill':    this.tone(300, 0.35, 'sawtooth', 0.2, 70); this.burst(0.25, 'lowpass', 700, 0.5); break;
      case 'hurt':    this.tone(220, 0.3, 'sawtooth', 0.35, 90); this.burst(0.2, 'lowpass', 500, 0.6); break;
      case 'jump':    this.tone(260, 0.15, 'sine', 0.15, 420); break;
      case 'land':    this.burst(0.1, 'lowpass', 400, 0.5); break;
      case 'pickup':  this.tone(660, 0.1, 'triangle', 0.2); setTimeout(() => this.sfx2(990), 70); break;
      case 'eat':     for (let i = 0; i < 3; i++) setTimeout(() => this.burst(0.07, 'bandpass', 1200, 0.4, 2), i * 120); break;
      case 'craft':   this.tone(520, 0.12, 'square', 0.12); setTimeout(() => this.tone(780, 0.2, 'square', 0.12), 110); break;
      case 'deny':    this.tone(160, 0.2, 'square', 0.15, 120); break;
      case 'place':   this.burst(0.1, 'lowpass', 600, 0.6); this.tone(110, 0.1, 'square', 0.2, 80); break;
      case 'break':   this.burst(0.2, 'bandpass', 700, 0.6, 0.6); break;
      case 'chop':    this.burst(0.08, 'bandpass', 900, 0.7, 1.5); this.tone(180, 0.09, 'triangle', 0.3, 100); break;
      case 'mine':    this.burst(0.05, 'highpass', 2500, 0.5); this.tone(900, 0.07, 'square', 0.12, 600); break;
      case 'death':   this.tone(400, 1, 'sawtooth', 0.3, 40); break;
    }
  }
  sfx2(f) { this.tone(f, 0.12, 'triangle', 0.2); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  }

  // s : { moving, sprint, onGround, swim, wade, biome, night, h (altitude), nearWater (0..1), danger }
  update(dt, s) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime, set = (p, v, k = 0.8) => p.gain.setTargetAtTime(v, t, k);

    // pas
    if (s.moving && s.onGround) {
      this.step -= dt;
      if (this.step <= 0) {
        this.step = s.sprint ? 0.28 : 0.45;
        if (s.wade) this.burst(0.25, 'bandpass', 1200, 0.35, 0.5);
        else switch (surfaceOf(s.biome)) {
          case 'snow':  this.burst(0.12, 'highpass', 2500, 0.18); break;
          case 'sand':  this.burst(0.14, 'bandpass', 1500, 0.2, 0.7); break;
          case 'stone': this.burst(0.05, 'highpass', 1800, 0.3); this.tone(300, 0.04, 'square', 0.05); break;
          default:      this.burst(0.09, 'lowpass', 700, 0.3);
        }
      }
    } else this.step = 0;

    // ambiances
    set(this.wind.gain, Math.min(0.22, 0.025 + Math.max(0, s.h) * 0.003 + (s.biome === 'mountain' || s.biome === 'snow' ? 0.05 : 0)));
    this.wind.filter.frequency.setTargetAtTime(350 + Math.max(0, s.h) * 8, t, 1);
    set(this.waves.gain, 0.2 * s.nearWater * (this.muted ? 0 : 1));
    set(this.cricket.gain, s.night && !['desert', 'tundra', 'snow', 'taiga', 'ocean', 'mountain'].includes(s.biome) ? 0.02 : 0);
    set(this.drone.gain, s.danger ? 0.12 : 0, 0.4);

    // oiseaux de jour en milieu végétal
    this.nextBird -= dt;
    if (this.nextBird <= 0) {
      this.nextBird = 2 + Math.random() * 6;
      if (!s.night && ['forest', 'plains', 'jungle'].includes(s.biome)) {
        const f = 2200 + Math.random() * 1800;
        for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) setTimeout(() => this.tone(f, 0.09, 'sine', 0.05, f * 1.3, this.ambG), i * 110);
      }
    }

    // musique générative : une note douce toutes les 3-7 s, parfois un accord
    this.nextNote -= dt;
    if (this.nextNote <= 0 && !s.danger) {
      this.nextNote = 3 + Math.random() * 4;
      const scale = s.biome === 'desert' ? SCALES.desert : s.night ? SCALES.night : SCALES.day;
      const root = (ROOT[s.biome] || 57) + (s.night ? -5 : 0);
      const pick = () => root + scale[Math.floor(Math.random() * scale.length)] + 12 * Math.floor(Math.random() * 2);
      const n = Math.random() < 0.25 ? [pick(), pick() + 7] : [pick()];
      for (const m of n) {
        this.tone(mtof(m), 5, 'sine', 0.35, null, this.musIn, 1.2);
        this.tone(mtof(m) * 1.003, 5, 'triangle', 0.12, null, this.musIn, 1.5);
      }
    }
  }
}
