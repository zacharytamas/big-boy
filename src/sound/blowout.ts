import type { Mixer } from './mixer';

export const warning = ({ ctx, mix, gain }: Mixer, seconds: number) => {
  const t = ctx.currentTime;
  const voice = ctx.createOscillator();
  voice.type = 'triangle';
  voice.frequency.value = 680;
  const envelope = gain(mix, 0);
  for (let i = 0; i < 4 - seconds; i += 1) {
    const at = t + i * 0.22;
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(0.19, at + 0.008);
    envelope.gain.setTargetAtTime(0, at + 0.12, 0.014);
  }
  voice.connect(envelope);
  voice.start(t);
  voice.stop(t + 0.7);
};

export const blowout = ({ ctx, mix, gain, filter, noise, space }: Mixer) => {
  // Briefly drop the engine and whistle tails before the pressure wave hits.
  const now = ctx.currentTime + 0.105;
  mix.gain.setTargetAtTime(0.05, ctx.currentTime, 0.012);
  mix.gain.setTargetAtTime(1, now - 0.005, 0.002);
  // Saturate only the blast. The extra harmonics carry the impact on small speakers.
  const impact = ctx.createWaveShaper();
  impact.curve = Float32Array.from(
    { length: 1025 },
    (_, i) => 0.85 * Math.tanh(2.2 * (i / 512 - 1))
  );
  impact.connect(mix);
  impact.connect(gain(space, 0.65));

  const burst = (
    delay: number,
    hz: number,
    level: number,
    decay: number,
    pan = 0
  ) => {
    const t = now + delay;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const position = ctx.createStereoPanner();
    position.pan.value = pan;
    position.connect(impact);
    const amp = gain(position, 0);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + Math.min(0.028, decay * 0.05));
    amp.gain.setTargetAtTime(0, t + decay * 0.09, decay * 0.16);
    const band = filter(amp, 'bandpass', hz, 0.85);
    band.frequency.setValueAtTime(hz, t);
    band.frequency.exponentialRampToValueAtTime(hz * 0.45, t + decay);
    source.connect(band);
    source.start(t, Math.random() * 4, decay * 1.35);
  };

  // Initial crack, chesty impact and venting steam.
  burst(0, 3600, 0.85, 0.24);
  burst(0.008, 340, 3.4, 1.15);
  burst(0.025, 92, 8, 2.25);
  burst(0.11, 1800, 0.4, 2.9);
  // Uneven reflections recede into a stereo rumble.
  burst(0.17, 480, 1.6, 0.85, -0.65);
  burst(0.32, 240, 2.2, 1.4, 0.7);
  burst(0.52, 105, 3.6, 3.7, -0.45);
  burst(0.87, 75, 3, 4.2, 0.52);
  burst(1.25, 160, 0.95, 2.8, -0.7);
  for (let i = 0; i < 24; i += 1) {
    const delay = 0.2 + Math.random() * 2.2;
    burst(
      delay,
      800 + Math.random() * 4200,
      0.21 / (delay + 0.5),
      0.04 + Math.random() * 0.15,
      Math.random() * 2 - 1
    );
  }
};
