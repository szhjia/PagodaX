import { IGNITION_TIME } from './flight.js';
import { renderScore } from './score.js';

function preference(name) {
  try { return localStorage.getItem('pagodax.'+name) !== 'off'; }
  catch { return true; }
}

export class FlightAudio {
  enabled = preference('sound');
  music = preference('music');
  context = null;
  scoreUnavailable = false;

  async start() {
    if (!this.enabled) return false;
    try {
      if (!this.context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) throw new Error('AUDIO_UNAVAILABLE');
        const ctx = this.context = new Audio();
        this.master = ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(ctx.destination);
        this.engine = ctx.createGain();
        this.engine.gain.value = 0;
        this.engine.connect(this.master);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass'; filter.frequency.value = 280;
        filter.connect(this.engine);
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let random = 718;
        for (let i = 0; i < data.length; i++) { random = (Math.imul(random, 1664525) + 1013904223) >>> 0; data[i] = random / 2147483648 - 1; }
        const source = ctx.createBufferSource();
        source.buffer = buffer; source.loop = true; source.connect(filter); source.start();
        for (const frequency of [39, 61]) {
          const oscillator = ctx.createOscillator();
          oscillator.frequency.value = frequency;
          const volume = ctx.createGain(); volume.gain.value = .11;
          oscillator.connect(volume); volume.connect(this.engine); oscillator.start();
        }
      }
      await this.context.resume();
    } catch (error) { this.enabled = false; throw error; }
    if (this.music && !this.rendering) {
      // Render once, then seek the resulting stereo buffer just like a film score.
      this.rendering = renderScore().then(buffer => { this.score=buffer; })
        .catch(() => { this.scoreUnavailable=true; });
    }
    await this.rendering;
    return this.enabled;
  }

  async toggle(name, playing) {
    const field = name === 'music' ? 'music' : 'enabled';
    this[field] = !this[field];
    try { localStorage.setItem('pagodax.'+name,this[field]?'on':'off'); } catch { /* Private mode */ }
    if (this[field] && playing) await this.start();
  }

  stopScore() {
    if (!this.source) return;
    const now = this.context.currentTime;
    this.volume.gain.setTargetAtTime(0,now,.009);
    this.source.stop(now+.05);
    this.source = null;
  }

  update(frame, playing) {
    if (!this.context) return;
    const ctx = this.context, now = ctx.currentTime;
    const active = this.enabled && playing && !document.hidden;
    this.master.gain.setTargetAtTime(active ? 1 : 0, now, .019);
    const countdownBeep = frame.time < IGNITION_TIME && frame.time % 1 < .09 ? .06 : 0;
    this.engine.gain.setTargetAtTime(frame.flame * .25 + countdownBeep, now, .04);
    if (!active || !this.music || !this.score) return this.stopScore();
    if (this.source && Math.abs(now - this.origin - frame.time) < .1) return;
    this.stopScore();
    this.source = ctx.createBufferSource();
    this.source.buffer = this.score;
    this.volume = ctx.createGain();
    this.volume.gain.value=0;
    this.volume.gain.setTargetAtTime(1,now,.01);
    this.source.connect(this.volume).connect(this.master);
    this.origin = now - frame.time;
    this.source.start(now,frame.time);
  }
  dispose() { this.context?.close(); }
}
