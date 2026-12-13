import type { Mixer } from './mixer';

export const createExhaust = (
  { ctx, space, gain, filter }: Mixer,
  output: AudioNode,
  chuffs: AudioBuffer[]
) => {
  const pipe = gain(output, 1.48);
  pipe.connect(gain(space, 0.38));
  // Burst length in milliseconds, including a nominal value for the full takes.
  const durations = [150, 180, 205, 230, 300, 420];
  const accents = [1, 0.86, 0.94, 0.83];
  // Keep the two engines two takes apart. Neither a pair nor its boundary
  // repeats a take, even when every stroke uses the same burst length.
  const energies = chuffs.map((buffer) => {
    const samples = buffer.getChannelData(0);
    let total = 0;
    for (const x of samples) {
      total += x * x;
    }
    return Math.sqrt(total / (buffer.sampleRate * 0.5));
  });
  const stroke = (
    at: number,
    bank: number,
    pair: number,
    load: number,
    interval: number,
    mph: number
  ) => {
    const family = (pair + 2 * bank) % 4;
    const ms = 1000 * interval * (0.62 + 0.46 * load) * (bank ? 0.94 : 1);
    const upper = durations.findIndex((d) => d >= ms);
    let slot = upper === -1 ? 5 : upper;
    if (upper > 0) {
      const fraction =
        (ms - durations[upper - 1]) / (durations[upper] - durations[upper - 1]);
      if (Math.random() > fraction) {
        slot -= 1;
      }
    }
    const id = family * 6 + slot;
    const src = ctx.createBufferSource();
    src.buffer = chuffs[id];
    const level =
      0.296 *
      (0.12 + 0.76 * load) *
      (0.166 / energies[id]) *
      (bank ? 0.72 : 1) *
      accents[family] *
      (0.97 + 0.06 * Math.random()) *
      Math.min(1, Math.sqrt(interval / 0.29));
    const env = gain(pipe, 0);
    const x = Math.max(0, Math.min(1, (mph - 30) / 13));
    const blend = x * x * (3 - 2 * x);
    const cutoff = (1700 + load * 8500) * (bank ? 0.88 : 1);
    const tone = filter(env, 'lowpass', cutoff * (1 - 0.28 * blend));
    // Mix B softens exhaust bass without attenuating wheel rumble.
    const high = Math.max(0, Math.min(1, (mph - 45) / 15));
    if (mph > 45) {
      const bass = filter(tone, 'lowshelf', 355);
      bass.gain.value = -5 * high * high * (3 - 2 * high);
      src.connect(bass);
    } else {
      src.connect(tone);
    }
    if (!blend) {
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(level, at + 0.004);
      const end = at + src.buffer.duration;
      env.gain.setValueAtTime(level, end - 0.02);
      env.gain.linearRampToValueAtTime(0, end);
      src.start(at);
      return;
    }
    // Fade toward a short stroke timed to the next pair. Keep a quiet release
    // and compensate for the different attack energies of the four recordings.
    const knee = interval * (bank ? 0.42 : 0.52);
    // Ease the gaps between pairs only at the top of the speed range.
    const release = interval * ((bank ? 0.91 : 1.04) + 0.16 * high);
    const tail = Math.min(
      src.buffer.duration,
      release + (src.buffer.duration - release) * (1 - blend) + 0.04
    );
    const residual = 1 - 0.94 * blend;
    const samples = src.buffer.getChannelData(0);
    let power = 0;
    for (
      let i = 0;
      i < Math.min(samples.length, tail * src.buffer.sampleRate);
      i += 4
    ) {
      const t = i / src.buffer.sampleRate;
      const shape = Math.min(
        1,
        t / 0.004,
        residual +
          (1 - residual) * Math.max(0, (release - t) / (release - knee))
      );
      const fade = t > release ? (tail - t) / (tail - release) : 1;
      power += 4 * (samples[i] * shape * fade) ** 2;
    }
    const makeup = Math.min(
      2.5,
      energies[id] * Math.sqrt((0.5 * src.buffer.sampleRate) / power)
    );
    const peak =
      level *
      makeup *
      (1 - 0.08 * high) *
      (bank ? 1 - 0.48 * blend : 1 + 0.13 * blend);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak, at + 0.004);
    env.gain.setValueAtTime(peak, at + knee);
    env.gain.linearRampToValueAtTime(peak * residual, at + release);
    env.gain.linearRampToValueAtTime(0, at + tail);
    src.start(at, 0, tail);
  };
  return stroke;
};
