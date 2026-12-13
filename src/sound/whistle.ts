import type { Mixer } from './mixer';

export const pullWhistle = (
  { ctx, mix, gain, filter, noise, space }: Mixer,
  whistle: AudioBuffer,
  p: number
) => {
  const t = ctx.currentTime;
  const voice = gain(mix, 0);
  voice.connect(space);
  const color = filter(voice, 'lowpass', 900 + 6500 * p * p);
  const nodes: AudioScheduledSourceNode[] = [];
  const tones: { o: OscillatorNode; g: GainNode; hz: number; delay: number }[] =
    [];
  const play = (s: AudioScheduledSourceNode, at = t) => {
    nodes.push(s);
    s.start(at);
    return s;
  };
  const mod = (param: AudioParam, hz: number, depth: number) => {
    const o = ctx.createOscillator();
    o.frequency.value = hz;
    o.connect(gain(param, depth));
    play(o);
  };
  const sample = ctx.createBufferSource();
  sample.buffer = whistle;
  // Exact repeating PCM at 44.1 kHz. Keep the attack outside the loop.
  sample.loop = true;
  sample.loopStart = 7;
  sample.loopEnd = 7 + 336_364 / 44_100;
  sample.connect(gain(color, 0.58));
  play(sample);

  const bank = gain(color, 0.37);
  // Each row is a resonant voice, its relative strength and onset delay.
  for (const [hz, amp, delay] of [
    [248.5, 0.206, 0.036],
    [290.4, 0.203, 0],
    [374, 0.146, 0.013],
    [415, 0.041, 0.06],
    [624, 0.036, 0.027],
    [788, 0.042, 0.058],
    [872, 0.026, 0.035],
  ]) {
    const o = ctx.createOscillator();
    const g = gain(bank, 0);
    const partials =
      hz < 400 ? [0, 1, 0.22, 0.19, 0.11, 0.055, 0.03, 0.02] : [0, 1, 0.1];
    o.setPeriodicWave(
      ctx.createPeriodicWave(
        new Float32Array(partials.length),
        Float32Array.from(partials)
      )
    );
    o.frequency.value = hz;
    o.detune.setValueAtTime(-95 - delay * 850, t);
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(amp, t + delay, 0.029 + delay * 0.55);
    o.connect(g);
    mod(o.detune, 1.2 + Math.random() * 2.3, 5 + Math.random() * 5);
    mod(o.detune, 5.5 + Math.random() * 2, 3.5);
    mod(g.gain, 0.47 + Math.random(), amp * 0.135);
    play(o, t + delay);
    tones.push({ o, g, hz, delay });
  }
  const hiss = ctx.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const steam = gain(bank, 0.32);
  hiss.connect(filter(steam, 'bandpass', 3150, 0.7));
  steam.gain.setTargetAtTime(0.115, t + 0.025, 0.085);
  play(hiss);

  const pressure = (value: number, at = ctx.currentTime) => {
    voice.gain.setTargetAtTime(
      0.08 + 0.78 * value,
      at,
      at === t ? 0.024 : 0.055
    );
    color.frequency.setTargetAtTime(800 + 7600 * value * value, at, 0.075);
    for (const { o, hz } of tones) {
      o.detune.setTargetAtTime(
        (value - 0.85) * (hz > 400 ? 85 : 49),
        at,
        at === t ? 0.12 : 0.09
      );
    }
    sample.detune.setTargetAtTime((value - 0.85) * 30, at, 0.08);
  };
  pressure(p, t);
  let closed = false;
  const release = (at = ctx.currentTime) => {
    if (closed) {
      return;
    }
    closed = true;
    const end = Math.max(at, t + 0.055);
    voice.gain.setTargetAtTime(0, end, 0.097);
    color.frequency.setTargetAtTime(520, end, 0.09);
    sample.detune.setTargetAtTime(-95, end, 0.14);
    for (const { o, g, hz, delay } of tones) {
      o.detune.setTargetAtTime(-150 - delay * 900, end, 0.115);
      g.gain.setTargetAtTime(0, end + 0.02, hz > 350 ? 0.057 : 0.15);
    }
    for (const s of nodes) {
      s.stop(end + 0.65);
    }
  };
  return { pressure, release };
};
