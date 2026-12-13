export type Mixer = ReturnType<typeof createMixer>;

export const createMixer = (ctx: BaseAudioContext) => {
  const gain = (target: AudioNode | AudioParam, level: number) => {
    const g = ctx.createGain();
    g.gain.value = level;
    if ('setValueAtTime' in target) {
      g.connect(target);
    } else {
      g.connect(target);
    }
    return g;
  };

  const mix = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 5;
  limiter.knee.value = 8;
  limiter.attack.value = 0.004;
  mix.connect(limiter).connect(gain(ctx.destination, 0.8));
  const rate = ctx.sampleRate;
  const noise = ctx.createBuffer(1, rate * 11, rate);
  const air = noise.getChannelData(0);
  for (let i = 0; i < air.length; i += 1) {
    air[i] = Math.random() * 2 - 1;
  }
  const space = ctx.createConvolver();
  const ir = ctx.createBuffer(2, Math.floor(rate * 2.6), rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = ir.getChannelData(ch);
    for (let i = Math.floor(0.042 * rate); i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-3.05 * i) / rate);
    }
    for (const [t, v] of [
      [0.11, 12],
      [0.27, 8],
      [0.48, 5],
    ]) {
      data[Math.floor((t + ch * 0.007) * rate)] = v;
    }
  }
  space.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.24;
  space.connect(wet).connect(mix);
  const filter = (
    target: AudioNode,
    type: BiquadFilterType,
    hz: number,
    q = 0.55
  ) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(target);
    return f;
  };

  return { ctx, mix, gain, filter, noise, space };
};
