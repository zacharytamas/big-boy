import { blowout, warning } from './blowout';
import { startEngine } from './engine';
import { createMixer } from './mixer';
import { loadEngine } from './samples';
import { pullWhistle } from './whistle';

// Each control can load independently on one shared audio context.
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
    return { ctx, graph, sample };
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
    // Browsers may block audio until a gesture. Until then the engine runs on
    // the suspended clock, and the first gesture starts it in place.
    unlock() {
      if (context && context.state !== 'running') void context.resume();
    },
    async engine() {
      const { ctx, graph, sample } = open();
      const buffers = await loadEngine(sample);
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
      const { ctx, graph, sample } = open();
      const ready = ctx.state === 'running' ? undefined : ctx.resume();
      const [buffer] = await Promise.all([sample('Whistle'), ready]);
      return () => {
        whistle = pullWhistle(graph, buffer, pressure);
        return () => {
          whistle?.release();
          whistle = undefined;
        };
      };
    },
    warning(seconds: number) {
      if (mixer) warning(mixer, seconds);
    },
    blowout() {
      if (mixer) blowout(mixer);
    },
    close() {
      if (context) void context.close();
      context = undefined;
      mixer = undefined;
      samples.clear();
    },
  };
}
