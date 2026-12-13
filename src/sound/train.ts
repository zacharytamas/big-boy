import { startEngine } from './engine';
import { createMixer } from './mixer';
import { loadEngine } from './samples';
import { pullWhistle } from './whistle';

// No audio context until a user gesture. Each control can load independently.
export function createTrain() {
  let context: AudioContext | undefined;
  let mixer: ReturnType<typeof createMixer> | undefined;
  const samples = new Map<string, Promise<AudioBuffer>>();
  let speed = 0,
    load = 0.66,
    pressure = 0.82;
  let whistle: ReturnType<typeof pullWhistle> | undefined;

  function open() {
    const ctx = (context ??= new AudioContext());
    const ready = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
    const graph = (mixer ??= createMixer(ctx));
    function sample(name: string) {
      let pending = samples.get(name);
      if (!pending) {
        pending = fetch('/sounds/' + name + '.wav')
          .then((response) => {
            if (!response.ok) throw new Error('Could not load ' + name);
            return response.arrayBuffer();
          })
          .then((data) => ctx.decodeAudioData(data))
          .catch((error) => {
            samples.delete(name);
            throw error;
          });
        samples.set(name, pending);
      }
      return pending;
    }
    return { ctx, graph, ready, sample };
  }

  return {
    setMotion(mph: number, effort: number) {
      speed = mph < 1 ? 0 : Math.min(mph, 60);
      load = effort;
    },
    setPressure(value: number) {
      pressure = value;
      whistle?.pressure(value);
    },
    async engine() {
      const { ctx, graph, ready, sample } = open();
      const [buffers] = await Promise.all([loadEngine(sample), ready]);
      return () => {
        const run = startEngine(graph, buffers, speed === 0);
        // A short lookahead lets the audio clock place strokes between UI ticks.
        function tick() {
          const now = ctx.currentTime;
          run.advance(now, now + 0.09, speed, load);
        }
        tick();
        const timer = window.setInterval(tick, 25);
        return () => {
          window.clearInterval(timer);
          run.stop();
        };
      };
    },
    async whistle() {
      const { graph, ready, sample } = open();
      const [buffer] = await Promise.all([sample('Whistle'), ready]);
      return () => {
        whistle = pullWhistle(graph, buffer, pressure);
        return () => {
          whistle?.release();
          whistle = undefined;
        };
      };
    },
    async bail() {
      const { graph, ready, sample } = open();
      const [buffer] = await Promise.all([sample('BailOff'), ready]);
      return (done: () => void) => {
        const { ctx, gain, mix } = graph;
        const source = ctx.createBufferSource();
        const volume = gain(mix, 0);
        source.buffer = buffer;
        source.connect(volume);
        volume.gain.setTargetAtTime(0.32, ctx.currentTime, 0.006);
        source.onended = done;
        source.start();
        return () => {
          source.onended = null;
          volume.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
          source.stop(ctx.currentTime + 0.05);
        };
      };
    },
    close() {
      if (context) void context.close();
      context = undefined;
      mixer = undefined;
      samples.clear();
    },
  };
}
