// Real Recorded CC0 Cinematic Audio Engine (ZERO toy synth oscillators!)
// Uses real recorded OGG/MP3 field & combat samples + Gothic Cathedral Reverb + AnalyserNode telemetry

function safeNum(v, fallback = 1) {
  return Number.isFinite(v) ? v : fallback;
}
function safeGain(v, fallback = 0.001) {
  const n = safeNum(v, fallback);
  return Math.max(0.0001, Math.min(2.0, n));
}

const OST_TRACKS = {
  fairytale_waltz: { label: 'Fairytale Waltz — Điệu Valse Phù Thủy', url: '/assets/audio/ost_fairytale_waltz.mp3' },
  mystery_waltz: { label: 'Ancient Mystery Waltz — Vũ Điệu Bí Ẩn', url: '/assets/audio/ost_mystery_waltz.mp3' },
  midnight_tale: { label: 'Midnight Tale — Truyện Cổ Nửa Đêm', url: '/assets/audio/ost_midnight_tale.mp3' },
  arcana: { label: 'The Fall of Arcana — Phép Thuật Hào Hùng', url: '/assets/audio/ost_arcana.mp3' },
  colossus: { label: 'Blackmoor Colossus — Đại Chiến Hợp Xướng', url: '/assets/audio/ost_colossus.mp3' },
};
const PLAYLIST_KEYS = Object.keys(OST_TRACKS);

const SAMPLE_URLS = {
  ambience: '/assets/audio/ambience_forge.ogg',
  ambienceDark: '/assets/audio/ambience_dark.ogg',
  cannon: '/assets/audio/cannon_blast.ogg',
  explosion: '/assets/audio/explosion_heavy.ogg',
  neigh: '/assets/audio/horse_neigh.ogg',
  bell: '/assets/audio/church_bell.mp3',
  warHorn: '/assets/audio/war_horn.ogg',
  cheer: '/assets/audio/victory_cheer.mp3',
  sword1: '/assets/audio/swords_1.ogg',
  sword2: '/assets/audio/swords_2.ogg',
  sword3: '/assets/audio/swords_3.ogg',
  sword4: '/assets/audio/swords_4.ogg',
  clash1: '/assets/audio/clashes_1.ogg',
  clash2: '/assets/audio/clashes_2.ogg',
  clash3: '/assets/audio/clashes_3.ogg',
  clash4: '/assets/audio/clashes_4.ogg',
  impact1: '/assets/audio/impacts_1.ogg',
  impact2: '/assets/audio/impacts_2.ogg',
  impact3: '/assets/audio/impacts_3.ogg',
  impact4: '/assets/audio/impacts_4.ogg',
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambienceGain = null;
    this.reverbSend = null;
    this.reverbNode = null;
    this.compressor = null;
    this.analyser = null;
    this.noiseBuffer = null;

    this.buffers = new Map();
    this.loadingPromise = null;
    this.samplesLoaded = false;

    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.musicVolume = 0.56;
    this.sfxVolume = 0.90;

    this.ostAudioEl = null;
    this.ostMediaNode = null;
    this.ambienceSource = null;
    this.currentTrackKey = 'fairytale_waltz';
    this.onTrackChange = null;

    this.customAudioEl = null;
    this.customSourceNode = null;
    this.customUrl = null;
    this.customTrackName = null;
    this.usingCustomOst = false;

    this._timeData = null;
    this._freqData = null;

    if (typeof window !== 'undefined') {
      window.__wizardAudio = this;
    }
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.94;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? this.musicVolume : 0.0001;

    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.value = this.sfxEnabled ? 0.24 : 0.0001;

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0.0001;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 16;
    this.compressor.ratio.value = 4.5;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.65;
    this._timeData = new Float32Array(this.analyser.fftSize);
    this._freqData = new Uint8Array(this.analyser.frequencyBinCount);

    // Warm Gothic Stone Cathedral Convolution Reverb
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this._createStoneHallIR(ctx, 2.2, 2.7);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.36;

    this.musicGain.connect(this.masterGain);
    this.ambienceGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.sfxGain.connect(this.reverbSend);
    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.masterGain);

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.noiseBuffer = this._createBrownNoise(ctx, 2.5);
    this.preloadSamples();
    return ctx;
  }

  async preloadSamples() {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      if (!this.ctx) return;
    await Promise.all(
      Object.entries(SAMPLE_URLS).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const decoded = await this.ctx.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(key, decoded);
        } catch {}
      })
    );
    this.samplesLoaded = true;
    if (this.ctx.state === 'running') {
      this._ensureLoopsRunning();
    }
    })();
    return this.loadingPromise;
  }

  _ensureOstElement() {
    if (!this.ctx || this.ostAudioEl) return this.ostAudioEl;
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    el.loop = false;
    el.addEventListener('ended', () => {
      if (this.musicEnabled && !this.usingCustomOst) {
        this.nextTrack();
      }
    });
    this.ostAudioEl = el;
    try {
      this.ostMediaNode = this.ctx.createMediaElementSource(el);
      this.ostMediaNode.connect(this.musicGain);
    } catch {}
    return el;
  }

  getCurrentTrackInfo() {
    const info = OST_TRACKS[this.currentTrackKey] || OST_TRACKS[PLAYLIST_KEYS[0]];
    return { key: this.currentTrackKey, label: info.label, url: info.url };
  }

  async selectTrack(trackKey) {
    if (!OST_TRACKS[trackKey]) return null;
    this.currentTrackKey = trackKey;
    this.usingCustomOst = false;
    if (this.customAudioEl) this.customAudioEl.pause();
    await this.unlock();

    const info = OST_TRACKS[trackKey];
    const el = this._ensureOstElement();
    if (el) {
      el.src = info.url;
      el.currentTime = 0;
      if (this.musicEnabled) {
        el.play().catch(() => {});
      }
    }
    if (this.onTrackChange) this.onTrackChange({ key: trackKey, label: info.label });
    return { key: trackKey, label: info.label };
  }

  async nextTrack() {
    const idx = PLAYLIST_KEYS.indexOf(this.currentTrackKey);
    const nextKey = PLAYLIST_KEYS[(idx + 1) % PLAYLIST_KEYS.length];
    return this.selectTrack(nextKey);
  }

  async unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {}
    }
    await this.preloadSamples();
    this._ensureLoopsRunning();
  }

  _ensureLoopsRunning() {
    if (!this.ctx) return;
    // 1. Streaming Hogwarts Symphonic Auto-Playlist (plays instantly, auto-cycles all 5 tracks!)
    if (this.musicEnabled && !this.usingCustomOst) {
      const el = this._ensureOstElement();
      const info = OST_TRACKS[this.currentTrackKey] || OST_TRACKS[PLAYLIST_KEYS[0]];
      if (el) {
        if (!el.src || !el.src.endsWith(info.url)) {
          el.src = info.url;
        }
        if (el.paused) {
          el.play().catch(() => {});
        }
      }
    }
    if (this.musicEnabled && this.usingCustomOst && this.customAudioEl) {
      this.customAudioEl.play().catch(() => {});
    }

    // 2. Real Dungeon Forge Fire + Dark Cavern Drone Ambience!
    if (this.sfxEnabled && !this.ambienceSource) {
      const amb = this.buffers.get('ambience');
      if (amb) {
        const src = this.ctx.createBufferSource();
        src.buffer = amb;
        src.loop = true;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1600;
        src.connect(lp);
        lp.connect(this.ambienceGain);
        src.start(0);
        this.ambienceSource = src;
      }
      const darkAmb = this.buffers.get('ambienceDark');
      if (darkAmb && !this.darkAmbSource) {
        const dSrc = this.ctx.createBufferSource();
        dSrc.buffer = darkAmb;
        dSrc.loop = true;
        const dg = this.ctx.createGain();
        dg.gain.value = 0.55;
        dSrc.connect(dg);
        dg.connect(this.ambienceGain);
        dSrc.start(0);
        this.darkAmbSource = dSrc;
      }
    }
  }

  _createStoneHallIR(ctx, duration = 2.2, decay = 2.7) {
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * duration));
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        lp = lp * 0.74 + (Math.random() * 2 - 1) * 0.26;
        data[i] = lp * env * 0.58;
      }
    }
    return buf;
  }

  _createBrownNoise(ctx, duration = 2.5) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      d[i] = Math.max(-1, Math.min(1, last * 3.2));
    }
    return buf;
  }

  _playSample(key, { gain = 1.0, rate = 1.0, delay = 0, lowpass = 0, highpass = 0 } = {}) {
    if (!this.ctx || !this.sfxEnabled) return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;

    const ctx = this.ctx;
    const st = ctx.currentTime + Math.max(0, safeNum(delay, 0));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.35, Math.min(2.2, safeNum(rate, 1.0)));

    let node = src;
    if (highpass > 20) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = highpass;
      node.connect(hp);
      node = hp;
    }
    if (lowpass > 20) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lowpass;
      node.connect(lp);
      node = lp;
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(safeGain(gain), st);
    node.connect(g);
    g.connect(this.sfxGain);
    src.start(st);
    return true;
  }

  _pickRandom(keys) {
    return keys[Math.floor(Math.random() * keys.length)];
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(
      this.musicEnabled ? safeGain(this.musicVolume) : 0.0001,
      now,
      0.08
    );
    if (this.usingCustomOst && this.customAudioEl) {
      if (this.musicEnabled) this.customAudioEl.play().catch(() => {});
      else this.customAudioEl.pause();
    } else if (this.ostAudioEl) {
      if (this.musicEnabled) this._ensureLoopsRunning();
      else this.ostAudioEl.pause();
    } else if (this.musicEnabled) {
      this._ensureLoopsRunning();
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? safeGain(this.sfxVolume) : 0.0001, now, 0.04);
    this.ambienceGain.gain.setTargetAtTime(this.sfxEnabled ? 0.24 : 0.0001, now, 0.08);
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, safeNum(v, 0.56)));
    if (this.ctx && this.musicEnabled) {
      this.musicGain.gain.setTargetAtTime(safeGain(this.musicVolume), this.ctx.currentTime, 0.05);
    }
    if (this.customAudioEl) this.customAudioEl.volume = this.musicVolume;
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, safeNum(v, 0.90)));
    if (this.ctx && this.sfxEnabled) {
      this.sfxGain.gain.setTargetAtTime(safeGain(this.sfxVolume), this.ctx.currentTime, 0.04);
    }
  }

  async loadCustomTrack(file) {
    if (!file) return null;
    await this.unlock();
    if (this.customUrl) URL.revokeObjectURL(this.customUrl);
    this.customUrl = URL.createObjectURL(file);
    this.customTrackName = file.name;

    if (this.ostAudioEl) {
      this.ostAudioEl.pause();
    }
    if (!this.customAudioEl) {
      const el = new Audio();
      el.loop = true;
      el.crossOrigin = 'anonymous';
      this.customAudioEl = el;
      try {
        this.customSourceNode = this.ctx.createMediaElementSource(el);
        this.customSourceNode.connect(this.musicGain);
      } catch {}
    }
    this.usingCustomOst = true;
    this.customAudioEl.src = this.customUrl;
    this.customAudioEl.volume = this.musicEnabled ? this.musicVolume : 0;
    if (this.musicEnabled) await this.customAudioEl.play().catch(() => {});
    return this.customTrackName;
  }

  clearCustomTrack() {
    this.usingCustomOst = false;
    this.customTrackName = null;
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.removeAttribute('src');
    }
    if (this.customUrl) {
      URL.revokeObjectURL(this.customUrl);
      this.customUrl = null;
    }
    this._ensureLoopsRunning();
  }

  // ===================== REAL RECORDED CINEMATIC COMBAT SFX =====================

  duckMusicForCombat(durationSec = 2.8) {
    if (!this.ctx || !this.musicGain || !this.musicEnabled) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(t);
    this.musicGain.gain.setTargetAtTime(safeGain(this.musicVolume * 0.28), t, 0.10);
    this.musicGain.gain.setTargetAtTime(safeGain(this.musicVolume), t + Math.max(0.6, durationSec), 0.55);
  }

  playSelectClick() {
    this.init();
    this._playSample('clash4', { gain: 0.24, rate: 1.75, highpass: 1200 });
  }

  // Crisp stone-crust cracking & steel unsheathing when warrior awakens (ZERO hollow thud!)
  playUnpetrify() {
    this.init();
    if (!this.ctx || !this.sfxEnabled) return;
    this._playSample('clash3', { gain: 0.42, rate: 1.42, highpass: 950 });
    this._playSample('sword2', { gain: 0.48, rate: 1.08, delay: 0.12 });
  }

  // Heavy granite dragging rumble (brown-noise rock scrape + low impact pulse)
  playStoneSlide(duration = 0.72) {
    this.init();
    if (!this.ctx || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dur = Math.max(0.25, Math.min(2.2, safeNum(duration, 0.72)));

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(115, t);
    bp.frequency.linearRampToValueAtTime(185, t + dur * 0.5);
    bp.frequency.linearRampToValueAtTime(95, t + dur);
    bp.Q.value = 1.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.58, t + 0.08);
    g.gain.setValueAtTime(0.52, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.8);
    src.stop(t + dur + 0.08);
  }

  playStoneThud(intensity = 1.0) {
    this.init();
    const k = Math.max(0.3, Math.min(1.5, safeNum(intensity, 1.0)));
    // Crisp solid stone settle (no muddy low-passed hollow "op op"!)
    this._playSample(this._pickRandom(['impact1', 'impact3']), {
      gain: 0.46 * k,
      rate: 1.05 + Math.random() * 0.22,
      highpass: 160,
    });
  }

  // Dramatic battle engagement: ducks music + crisp steel unsheathe & blade ring (ZERO "op op" drum mud!)
  playCombatStinger(durationSec = 1.6) {
    this.init();
    if (!this.ctx || !this.sfxEnabled) return;
    this.duckMusicForCombat(durationSec + 1.4);
    this.playUnpetrify();
    this._playSample('sword1', { gain: 0.55, rate: 1.04, delay: 0.18 });
    this._playSample('clash2', { gain: 0.48, rate: 1.18, delay: 0.36, highpass: 600 });
  }

  // REAL crisp steel-on-steel recorded Parry Clash!
  playParryClash() {
    this.init();
    const c1 = this._pickRandom(['clash1', 'clash2', 'clash3', 'clash4']);
    const c2 = this._pickRandom(['clash2', 'clash4', 'clash1', 'clash3']);
    this._playSample(c1, { gain: 1.05, rate: 0.96 + Math.random() * 0.16, highpass: 240 });
    this._playSample(c2, { gain: 0.58, rate: 1.18 + Math.random() * 0.15, delay: 0.04, highpass: 800 });
  }

  // REAL recorded steel weapon slash whoosh!
  playHeavyWhoosh(pitch = 1.0) {
    this.init();
    const s = this._pickRandom(['sword1', 'sword2', 'sword3', 'sword4']);
    this._playSample(s, { gain: 0.92, rate: (0.78 + Math.random() * 0.18) * safeNum(pitch, 1.0) });
  }

  // REAL recorded booming artillery Cannon Blast (for Bishop Cannoneer!)
  playCannonBlast() {
    this.init();
    this._playSample('cannon', { gain: 1.35, rate: 0.88 + Math.random() * 0.10 });
    this._playSample('explosion', { gain: 0.85, rate: 0.76, delay: 0.04, lowpass: 850 });
  }

  // REAL recorded Horse Neigh (for Mounted Cavalry Knight!)
  playHorseNeigh() {
    this.init();
    this._playSample('neigh', { gain: 0.85, rate: 0.92 + Math.random() * 0.14 });
  }

  playQueenDraw() {
    this.init();
    this._playSample('sword1', { gain: 0.82, rate: 1.12 });
    this._playSample('clash2', { gain: 0.45, rate: 1.32, delay: 0.08 });
  }

  playBishopChime() {
    this.init();
    this.playCannonBlast();
  }

  // REAL recorded Stone Shatter & Destruction Explosion (crisp blast + ringing steel, ZERO muddy "op op"!)
  playShatterBurst(intensity = 1.0) {
    this.init();
    if (!this.ctx || !this.sfxEnabled) return;
    const k = Math.max(0.5, Math.min(1.5, safeNum(intensity, 1.0)));

    // 1. Crisp booming explosion (natural speed — never sluggish/muddy!)
    this._playSample('explosion', { gain: 1.25 * k, rate: 0.98 + Math.random() * 0.12 });
    // 2. Razor-sharp steel cleave + armor shatter ring
    this._playSample(this._pickRandom(['clash1', 'clash2', 'clash3', 'clash4']), { gain: 0.92 * k, rate: 1.02, highpass: 300 });
    this._playSample(this._pickRandom(['sword1', 'sword3']), { gain: 0.65 * k, rate: 1.15, delay: 0.03 });
    // 3. Crisp high-passed tumbling stone/metal debris clatter (bright & crunchy, NEVER "op op"!)
    const clatterKeys = ['clash3', 'clash4', 'impact3', 'clash2'];
    for (let i = 0; i < 4; i++) {
      const delay = 0.12 + i * 0.16 + Math.random() * 0.08;
      this._playSample(clatterKeys[i], {
        gain: (0.34 - i * 0.06) * k,
        rate: 1.22 + Math.random() * 0.45,
        delay,
        highpass: 850,
      });
    }
  }

  // REAL recorded Gothic Cathedral Church Bell!
  playCheckBell() {
    this.init();
    this._playSample('bell', { gain: 0.92, rate: 0.88 });
  }

  // Epic Medieval War Horn (for Castling, Pawn Promotion & Victory Salute!)
  playWarHorn(gain = 0.85) {
    this.init();
    this._playSample('warHorn', { gain, rate: 0.94 + Math.random() * 0.08 });
  }

  // Army Triumph Roar (War Horn + multi-layered staggered warrior cheers at Act 3 Victory!)
  playVictoryCheer() {
    this.init();
    this._playSample('warHorn', { gain: 0.92, rate: 0.98 });
    this._playSample('cheer', { gain: 0.85, rate: 0.96, delay: 0.12 });
    this._playSample('cheer', { gain: 0.72, rate: 0.82, delay: 0.35 });
    this._playSample('cheer', { gain: 0.65, rate: 1.08, delay: 0.58 });
  }

  // GRAND VICTORY FINALE AUDIO: Cathedral Bell + Sword Drop Clangs + Celebratory Cannon Salute + Epic Choir Swell!
  playKingSurrender() {
    this.init();
    this._playSample('bell', { gain: 1.15, rate: 0.78 });
    this._playSample('clash1', { gain: 0.88, rate: 0.96, delay: 0.45, highpass: 240 });
    this._playSample('clash3', { gain: 0.56, rate: 1.12, delay: 0.78, highpass: 350 });
    this._playSample('clash4', { gain: 0.34, rate: 1.26, delay: 1.04, highpass: 450 });
    // Celebratory 3-gun royal victory artillery salute + grand bell resonance!
    this._playSample('cannon', { gain: 0.85, rate: 0.92, delay: 1.45 });
    this._playSample('cannon', { gain: 0.92, rate: 0.86, delay: 2.05 });
    this._playSample('bell', { gain: 0.95, rate: 0.95, delay: 2.30 });
    // Automatically swell into Epic Choir Boss Victory Soundtrack ("Blackmoor Colossus") unless user loaded custom MP3!
    if (this.musicEnabled && !this.usingCustomOst) {
      setTimeout(() => {
        this.selectTrack('colossus').catch(() => {});
      }, 1250);
    }
  }

  getAnalyserMetrics() {
    if (!this.ctx || !this.analyser || !this._timeData) {
      return { initialized: false, state: 'uninitialized', rms: 0, peak: 0, avgFreq: 0, hasNaN: false };
    }
    this.analyser.getFloatTimeDomainData(this._timeData);
    this.analyser.getByteFrequencyData(this._freqData);

    let sumSq = 0;
    let peak = 0;
    let hasNaN = false;
    for (let i = 0; i < this._timeData.length; i++) {
      const v = this._timeData[i];
      if (!Number.isFinite(v)) { hasNaN = true; continue; }
      const av = Math.abs(v);
      if (av > peak) peak = av;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this._timeData.length);
    let freqSum = 0;
    for (let i = 0; i < this._freqData.length; i++) freqSum += this._freqData[i];

    return {
      initialized: true,
      state: this.ctx.state,
      samplesLoaded: this.samplesLoaded,
      bufferCount: this.buffers.size,
      rms,
      peak,
      avgFreq: freqSum / this._freqData.length,
      hasNaN,
      musicEnabled: this.musicEnabled,
      sfxEnabled: this.sfxEnabled,
    };
  }
}
