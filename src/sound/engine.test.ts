import { assert, describe, expect, it, vi } from 'vitest';

import { startEngine } from './engine';
import type { Mixer } from './mixer';
import { loadEngine } from './samples';

// Capture what gets scheduled on the audio clock, independent of wall-clock timers.
const recordEngine = async (spinUp = false) => {
  const starts: {
    name: string;
    at: number;
    duration?: number;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const shelves: { value: number }[] = [];
  const node = () => {
    const param = {
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
    };
    return {
      gain: param,
      frequency: param,
      pan: param,
      connect(target: AudioNode) {
        return target;
      },
      buffer: null as { name: string } | null,
      start(at = 0, _offset?: number, duration?: number) {
        if (this.buffer) {
          starts.push({
            name: this.buffer.name,
            at,
            duration,
            stop: this.stop,
          });
        }
      },
      stop: vi.fn<AudioScheduledSourceNode['stop']>(),
    };
  };
  const mixer = {
    ctx: {
      currentTime: 0,
      createBufferSource: node,
      createOscillator: node,
      createStereoPanner: node,
    },
    gain: node,
    filter(_target: AudioNode, type: string) {
      const f = node();
      if (type === 'lowshelf') {
        shelves.push(f.gain);
      }
      return f;
    },
  } as unknown as Mixer;
  const buffers = await loadEngine((name) =>
    Promise.resolve({
      name,
      duration: name === 'Startup' ? 24 : 0.5,
      sampleRate: 44_100,
      getChannelData: () => new Float32Array(22_050).fill(0.1),
    } as unknown as AudioBuffer)
  );
  const run = startEngine(mixer, buffers, spinUp);
  return {
    run,
    starts,
    shelves,
    chuffs: () => starts.filter((s) => s.name.startsWith('Chuff')),
  };
};

describe('engine', () => {
  it('tight pairs follow driver rotation across overlapping scheduling windows', async () => {
    const { run, chuffs, shelves } = await recordEngine();
    for (let i = 0; i < 37; i += 1) {
      run.advance(i * 0.025, i * 0.025 + 0.09, 12, 0.66);
    }
    const hits = chuffs();
    expect(hits.map((h) => h.name.slice(0, 6))).toStrictEqual([
      'Chuff1',
      'Chuff3',
      'Chuff2',
      'Chuff4',
      'Chuff3',
      'Chuff1',
      'Chuff4',
      'Chuff2',
    ]);
    expect(hits[1].at).toBeCloseTo(0.02655, 4);
    expect(hits[2].at).toBeCloseTo(0.25287, 4);
    expect(hits.every((h) => h.duration === undefined)).toBeTruthy();
    expect(shelves).toHaveLength(0);
  });

  it('adaptive decay shortens with speed and Mix B only cuts the upper-speed exhaust bass', async () => {
    const { run, chuffs, shelves } = await recordEngine();
    run.advance(0, 0.05, 45, 0.72);
    const [first] = chuffs();
    assert.isDefined(first.duration);
    expect(shelves).toHaveLength(0);
    run.advance(0.05, 0.15, 60, 0.72);
    expect(chuffs()[2].duration).toBeLessThan(first.duration);
    expect(shelves.map((s) => s.value)).toStrictEqual([-5, -5, -5, -5]);
  });

  it('idle starts the fire and turbine, coasting adds joints without exhaust, stop cancels delayed playback', async () => {
    const { run, starts, chuffs } = await recordEngine(true);
    run.advance(0, 1, 0, 0.66);
    expect(starts.map((s) => s.name)).toStrictEqual([
      'OilFireLoop',
      'RunningLoop',
      'Startup',
    ]);
    const [, steady] = starts;
    expect(steady.at).toBeCloseTo(22.35);
    run.advance(1, 2, 15, 0);
    expect(starts.filter((s) => s.name.startsWith('RailJoint'))).toHaveLength(
      3
    );
    expect(chuffs()).toHaveLength(0);
    run.stop();
    expect(steady.stop).toHaveBeenCalledOnce();
  });
});
