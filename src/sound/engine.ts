import { driverTurnsPerSecond } from '../drivers';
import { createExhaust } from './exhaust';
import type { Mixer } from './mixer';
import type { EngineSamples } from './samples';

export const startEngine = (
  mixer: Mixer,
  { oil, startup, runningLoop, jointSamples, chuffs }: EngineSamples,
  spinUp: boolean
) => {
  const { ctx, mix, space, gain, filter, noise } = mixer;
  // Each run owns its output and looping sources, including the delayed turbine.
  const output = gain(mix, 1);
  const loops: AudioBufferSourceNode[] = [];
  // Two sets of drivers. Schedule the beats, never transpose a running loop.
  const motion = gain(output, 1.55);
  const stroke = createExhaust(mixer, output, chuffs);
  const rods = gain(motion, 1);
  rods.connect(gain(space, 0.26));
  // A listening-position approximation: two prominent axles and a more distant pair.
  const joints = gain(output, 1);
  joints.connect(gain(space, 0.33));
  const crossings = [
    [3, 1, -0.16],
    [9, 0.82, -0.12],
    [20, 0.53, 0.18],
    [26, 0.42, 0.21],
  ];
  let crossing = 0;
  let feet = 0;
  let lastTake = -1;
  const bag: number[] = [];
  const swap = (i: number, j: number) => {
    const take = bag[i];
    bag[i] = bag[j];
    bag[j] = take;
  };
  const nextTake = () => {
    if (!bag.length) {
      bag.push(...jointSamples.keys());
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        swap(i, j);
      }
      if (bag.at(-1) === lastTake) {
        swap(0, bag.length - 1);
      }
    }
    const take = bag.pop();
    if (take === undefined) {
      throw new Error('Missing rail joint samples');
    }
    lastTake = take;
    return lastTake;
  };
  const clank = (i: number, at: number, level: number, pan: number) => {
    const src = ctx.createBufferSource();
    const pos = ctx.createStereoPanner();
    src.buffer = jointSamples[i];
    pos.pan.value = pan;
    const amp = gain(joints, 0);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(level, at + 0.0007);
    src.connect(pos).connect(amp);
    src.start(at);
  };
  const track = (start: number, end: number, mph: number) => {
    const fps = (mph * 5280) / 3600;
    const until = feet + (end - start) * fps;
    while (true) {
      const [offset, strength, pan] = crossings[crossing % 4];
      const mark = 39 * Math.floor(crossing / 4) + offset;
      if (mark >= until) {
        break;
      }
      const level = (0.24 + 0.3 * Math.sqrt(mph / 30)) * strength;
      clank(nextTake(), start + (mark - feet) / fps, level, pan);
      crossing += 1;
    }
    feet = until;
  };

  const flame = gain(motion, 0);
  const burner = ctx.createBufferSource();
  burner.buffer = oil;
  burner.loop = true;
  burner.connect(flame);
  burner.start();
  loops.push(burner);

  const startTurbine = () => {
    const t = ctx.currentTime;
    const gate = gain(motion, 0);
    gate.gain.setTargetAtTime(1, t, 0.085);
    const play = (
      buffer: AudioBuffer,
      loop: boolean,
      at: number,
      level: number
    ) => {
      const src = ctx.createBufferSource();
      const amp = gain(gate, level);
      src.buffer = buffer;
      src.loop = loop;
      src.connect(amp);
      src.start(at);
      loops.push(src);
      return amp.gain;
    };
    const end = spinUp ? t + startup.duration : t;
    const overlap = 1.65;
    const steady = play(
      runningLoop,
      true,
      spinUp ? end - overlap : t,
      spinUp ? 0 : 0.092
    );
    if (spinUp) {
      const spin = play(startup, false, t, 0.36);
      for (let i = 0; i <= 48; i += 1) {
        const at = end - overlap + (overlap * i) / 48;
        const angle = (Math.PI * i) / 96;
        spin.linearRampToValueAtTime(0.36 * Math.cos(angle), at);
        steady.linearRampToValueAtTime(0.092 * Math.sin(angle), at);
      }
    }
  };
  startTurbine();
  // Separate bands for tire rumble, running gear, draft and escaping steam.
  const bed = (hz: number, q: number, high: number, offset: number) => {
    const s = ctx.createBufferSource();
    const g = gain(motion, 0);
    s.buffer = noise;
    s.loop = true;
    const band = filter(filter(g, 'highpass', high), 'bandpass', hz, q);
    s.connect(band);
    s.start(0, offset);
    loops.push(s);
    return (level: number, freq: number, t: number) => {
      g.gain.setTargetAtTime(level, t, 0.085);
      band.frequency.setTargetAtTime(freq, t, 0.16);
    };
  };
  const low = bed(80, 1.5, 34, 0.12);
  const wheels = bed(440, 1.2, 195, 2.63);
  const steam = bed(3200, 0.75, 1450, 8.72);
  let last = -1;
  const rolling = (t: number, mph: number, load: number) => {
    if (t - last < 0.035) {
      return;
    }
    last = t;
    const v = Math.sqrt(mph / 60);
    const sway = 1 + 0.09 * Math.sin(t * 3.3) + 0.06 * Math.sin(t * 5.9);

    low(0.84 * v * sway, 72 + 45 * v, t);
    wheels((0.123 * v) / sway, 335 + 425 * v, t);
    flame.gain.setTargetAtTime(0.125 + 0.092 * load * v, t, 0.48);
    steam((0.005 + 0.012 * load * v) * sway, 2630 + 450 * Math.sin(t * 1.7), t);
  };

  const stop = () => {
    const t = ctx.currentTime;
    output.gain.setTargetAtTime(0, t, 0.035);
    for (const source of loops) {
      source.stop(t + 0.25);
    }
  };
  // A short impact followed by the quieter return of the linkage.
  const knock = (at: number, bank: number, strength: number) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = bank ? 0.22 : -0.22;
    pan.connect(rods);
    const env = gain(pan, 0);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(strength, at + 0.002);
    env.gain.exponentialRampToValueAtTime(0.00001, at + 0.115);
    const hit = ctx.createBufferSource();
    hit.buffer = noise;
    hit.connect(filter(env, 'bandpass', bank ? 1210 : 960, 0.82));
    hit.start(at, Math.random(), 0.115);
    for (const [hz, level] of [
      [305, 0.29],
      [757, 0.15],
      [1923, 0.065],
    ]) {
      const ring = ctx.createOscillator();
      ring.frequency.value =
        hz * (bank ? 1.12 : 1) * (0.98 + Math.random() * 0.04);
      ring.connect(gain(env, level));
      ring.start(at);
      ring.stop(at + 0.115);
    }
  };
  let index = 0;
  let next = 0;
  let phase = 0;
  const advance = (from: number, to: number, mph: number, load: number) => {
    rolling(from, mph, load);
    if (mph <= 0) {
      next = to;
      phase = 0;
      index = 0;
      return;
    }
    if (next + 1e-6 < from) {
      phase = 0;
      index = 0;
      next = from;
    }
    const interval = 1 / (4 * driverTurnsPerSecond(mph));
    if (to <= next) {
      return;
    }
    track(next, to, mph);
    const endPhase = phase + (to - next) / interval;
    while (true) {
      const pair = Math.floor(index / 2);
      const bank = index % 2;
      const drift = Math.sin(pair * 0.063);
      const offset = 0.105 + 0.075 * drift;
      const beatPhase = pair + (bank ? offset : 0);
      if (beatPhase >= endPhase) {
        break;
      }
      if (beatPhase >= phase) {
        const at = next + (beatPhase - phase) * interval;
        if (load > 0) {
          stroke(at, bank, pair, load, interval, mph);
        }
      }
      index += 1;
    }
    // Schedule from wheel phase so changing speed preserves the timing between strokes.
    for (let k = Math.floor(phase / 2); k * 2 < endPhase; k += 1) {
      for (const [offset, bank, weight] of [
        [0.58, 0, 1],
        [0.92 + 0.13 * Math.sin(k * 0.126), 1, 0.65],
        [1.64, 0, 0.53],
      ]) {
        const pos = k * 2 + offset;
        if (pos < phase || pos >= endPhase) {
          continue;
        }
        const at = next + (pos - phase) * interval;
        knock(
          at,
          bank,
          weight *
            (0.17 + 0.07 * Math.sqrt(mph / 60)) *
            (0.8 + 0.4 * Math.random())
        );
      }
    }
    phase = endPhase;
    next = to;
  };

  return { advance, stop };
};
