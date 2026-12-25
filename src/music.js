// Music-box arrangement of "Silent Night" (F. X. Gruber, 1818, public domain),
// synthesized live with Web Audio. No samples, no network.
const UNIT = 0.62; // one quarter note, seconds
const KEY = 14; // transpose C -> D, one octave up
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// [note (C major, MIDI), length in units]
const G = 67, A = 69, B = 71, C5 = 72, D5 = 74, E5 = 76, F5 = 77, E = 64, F = 65, D = 62, C = 60;
const MELODY = [
  [G, 1.5], [A, 0.5], [G, 1], [E, 3],
  [G, 1.5], [A, 0.5], [G, 1], [E, 3],
  [D5, 2], [D5, 1], [B, 3],
  [C5, 2], [C5, 1], [G, 3],
  [A, 2], [A, 1], [C5, 1.5], [B, 0.5], [A, 1],
  [G, 1.5], [A, 0.5], [G, 1], [E, 3],
  [A, 2], [A, 1], [C5, 1.5], [B, 0.5], [A, 1],
  [G, 1.5], [A, 0.5], [G, 1], [E, 3],
  [D5, 2], [D5, 1], [F5, 1.5], [D5, 0.5], [B, 1],
  [C5, 3], [E5, 3],
  [C5, 1.5], [G, 0.5], [E, 1], [G, 1.5], [F, 0.5], [D, 1],
  [C, 6],
];
const CH = {
  C: [48, 55, 60, 64], G: [43, 55, 59, 65], F: [41, 53, 57, 60],
  Am: [45, 52, 57, 60], Dm: [50, 57, 60, 65], Ce: [52, 55, 60, 64],
};
// One chord per three units. The second pass is gently reharmonized.
const PLAIN = 'C C C C G G C C F F C C F F C C G G C C C G C C'.split(' ');
const RICH = 'C Am F Ce G G Am C F F C Am F Dm C Am G G Am Ce C G F C'.split(' ');
export const PASS = 72 * UNIT;

function impulse(ctx, seconds) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * t); // darker as it decays
      d[i] = lp * (1 - t) ** 3.2 * Math.min(1, i / 400);
    }
  }
  return buf;
}

export function createRig(ctx) {
  const master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 3;
  const limit = ctx.createDynamicsCompressor(); // catches effects landing on top of the tune
  limit.threshold.value = -9;
  limit.knee.value = 3;
  limit.ratio.value = 20;
  limit.attack.value = 0.001;
  limit.release.value = 0.12;
  const trim = ctx.createGain();
  trim.gain.value = 0.62;
  master.connect(comp).connect(limit).connect(trim).connect(ctx.destination);
  const dry = ctx.createGain();
  dry.connect(master);
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, 3.6);
  wet.connect(verb).connect(master);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  return { ctx, master, dry, wet, noise };
}

function out(rig, pan, send) {
  const p = rig.ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(rig.dry);
  const s = rig.ctx.createGain();
  s.gain.value = send;
  p.connect(s).connect(rig.wet);
  return p;
}

// A plucked steel tine: strong fundamental, inharmonic upper partials that die fast.
function tine(rig, t, note, vel, pan = 0) {
  const { ctx } = rig;
  const f = midi(note);
  const bus = out(rig, pan, 0.9);
  const long = Math.min(3.2, 1100 / f + 1.1);
  for (const [ratio, amp, dec] of [[1, 1, long], [2.002, 0.16, long * 0.5], [3.01, 0.1, 0.45], [6.27, 0.09, 0.12]]) {
    if (f * ratio > 15000) continue;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f * ratio;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel * amp, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dec + 0.02);
  }
}

function pad(rig, t, notes, dur, vel) {
  const { ctx } = rig;
  const bus = out(rig, 0, 0.7);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(420, t);
  lp.frequency.linearRampToValueAtTime(1000, t + dur * 0.6);
  lp.connect(bus);
  notes.forEach((n, i) => {
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i ? 'sawtooth' : 'triangle';
      o.frequency.value = midi(n);
      o.detune.value = det;
      const v = vel * (i ? 0.32 : 1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.7);
      g.gain.setValueAtTime(v, t + dur - 0.1);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.9);
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + dur + 1);
    }
  });
}

function hiss(rig, t, { from, to, dur, vel, q = 1, attack = 0.02, type = 'bandpass', pan = 0, send = 0.5 }) {
  const { ctx } = rig;
  const s = ctx.createBufferSource();
  s.buffer = rig.noise;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out(rig, pan, send));
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}

// Every event of one 72-unit pass, as [time offset, play(rig, absoluteTime), isMelody].
export function passEvents(pass) {
  const rich = pass % 2 === 1;
  const ev = [];
  let u = 0;
  MELODY.forEach(([n, len], i) => {
    const at = u * UNIT + (i ? Math.random() * 0.012 : 0);
    const accent = u % 3 === 0 ? 1 : 0.82;
    ev.push([at, (r, t) => tine(r, t, n + KEY, 0.2 * accent, 0.08), true]);
    if (rich && len >= 1) ev.push([at + 0.02, (r, t) => tine(r, t, n + KEY + 12, 0.045, 0.35)]);
    u += len;
  });
  (rich ? RICH : PLAIN).forEach((name, i) => {
    const ch = CH[name];
    const base = i * 3 * UNIT;
    [0, 1, 2, 3, 2, 1].forEach((k, j) => {
      const v = (j === 0 ? 0.085 : 0.05) * (rich ? 1 : 0.85);
      ev.push([base + j * UNIT * 0.5 + Math.random() * 0.01, (r, t) => tine(r, t, ch[k] + KEY, v, -0.35 + k * 0.12)]);
    });
    if (rich || i >= 12) {
      ev.push([base, (r, t) => pad(r, t, [ch[0] + 2, ch[1] + 2, ch[2] + 2, ch[3] + 2], 3 * UNIT, rich ? 0.05 : 0.028)]);
    }
    if (rich) {
      for (let j = 0; j < 3; j++) { // distant sleigh bells
        ev.push([base + j * UNIT, (r, t) => hiss(r, t, { type: 'highpass', from: 7500, to: 8500, dur: 0.16, vel: j ? 0.008 : 0.014, pan: 0.4, send: 0.6 })]);
      }
    }
  });
  return ev.sort((a, b) => a[0] - b[0]);
}

const PENTA = [0, 2, 4, 7, 9];
const scale = (i) => 74 + 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5];

export const sfx = {
  scatter(r, t) {
    hiss(r, t, { from: 300, to: 5200, dur: 1.5, vel: 0.16, q: 0.7, attack: 0.05 });
    thump(r, t, 0.4, 95);
    for (let i = 0; i < 14; i++) tine(r, t + 0.03 + i * 0.045 + i * i * 0.0016, scale(14 - i), 0.05 * (1 - i / 20), Math.sin(i * 2.1) * 0.8);
  },
  heart(r, t) {
    hiss(r, t, { from: 3200, to: 380, dur: 1.2, vel: 0.07, q: 1, attack: 0.5 });
    [0, 2, 4, 5, 7].forEach((n, i) => tine(r, t + 0.35 + i * 0.09, scale(n), 0.07, -0.4 + i * 0.2));
  },
  tree(r, t) {
    hiss(r, t, { from: 420, to: 7000, dur: 1.7, vel: 0.08, q: 1, attack: 1.0 });
    for (let i = 0; i < 16; i++) tine(r, t + 0.25 + i * 0.075, scale(i - 1), 0.03 + i * 0.0025, Math.sin(i * 1.7) * 0.7);
  },
  beat(r, t) {
    thump(r, t, 0.3, 62);
    thump(r, t + 0.27, 0.18, 54);
  },
};

function thump(rig, t, vel, f) {
  const o = rig.ctx.createOscillator();
  const g = rig.ctx.createGain();
  o.frequency.setValueAtTime(f * 1.7, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
  o.connect(g).connect(out(rig, 0, 0.15));
  o.start(t);
  o.stop(t + 0.4);
}

export class Player {
  constructor() { this.rig = null; this.on = false; this.notes = []; }

  start() {
    if (!this.rig) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.rig = createRig(ctx);
      this.rig.master.gain.value = 0;
      this.pass = 0;
      this.passAt = ctx.currentTime + 0.9;
      this.queue = passEvents(0);
      setInterval(() => this.pump(), 200);
    }
    this.setOn(true);
  }

  setOn(on) {
    if (!this.rig) return;
    this.on = on;
    const { ctx, master } = this.rig;
    clearTimeout(this.sleep);
    if (on) ctx.resume();
    else this.sleep = setTimeout(() => ctx.suspend(), 700); // pause the tune, not just mute it
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(on ? 1.5 : 0, ctx.currentTime, 0.15);
    if (on) this.pump();
  }

  // Tab hidden: hold the tune; visible again: carry on where it stopped.
  hold(hidden) {
    if (this.rig && this.on) hidden ? this.rig.ctx.suspend() : this.rig.ctx.resume();
  }

  pump() {
    const { ctx } = this.rig;
    if (ctx.state !== 'running') return;
    const horizon = ctx.currentTime + 0.9;
    for (;;) {
      if (!this.queue.length) {
        this.pass++;
        this.passAt += PASS;
        this.queue = passEvents(this.pass);
      }
      const at = this.passAt + this.queue[0][0];
      if (at > horizon) return;
      const [, play, lead] = this.queue.shift();
      const t = Math.max(at, ctx.currentTime + 0.005);
      play(this.rig, t);
      if (lead) this.notes.push(t);
    }
  }

  fx(name) {
    if (this.rig && this.on && this.rig.ctx.state === 'running') sfx[name](this.rig, this.rig.ctx.currentTime + 0.01);
  }

  // True once per melody note as it sounds.
  struck() {
    if (!this.on || !this.notes.length || this.notes[0] > this.rig.ctx.currentTime) return false;
    this.notes.shift();
    return true;
  }
}
