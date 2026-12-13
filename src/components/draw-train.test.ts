import { describe, expect, it, vi } from 'vitest';

import { createScene } from './draw-train';

vi.stubGlobal('Path2D', vi.fn<typeof Path2D>());

// Draws frames on a stub canvas and counts the white whistle puffs in each.
const scene = () => {
  let fill = '';
  let puffs = 0;
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_, key) =>
      key === 'fillRect'
        ? () => {
            if (fill === '#fff') {
              puffs += 1;
            }
          }
        : () => {},
    set: (_, key, value) => {
      if (key === 'fillStyle') {
        fill = value;
      }
      return true;
    },
  });
  const draw = createScene(ctx, new Image());
  return (whistling: boolean, time: number, still = false) => {
    puffs = 0;
    draw({ mph: 0, whistling, load: 0 }, 0, time, still);
    return puffs;
  };
};

describe('whistle steam', () => {
  it.each([10, 30, 60, 120])(
    'a held whistle keeps a steady plume at %i fps that drifts away after release',
    (fps) => {
      const frame = scene();
      let t = 0;
      for (; t < 3; t += 1 / fps) {
        frame(true, t);
      }
      const held = frame(true, t);
      expect(held).toBeGreaterThanOrEqual(17);
      expect(held).toBeLessThanOrEqual(19);
      t += 1 / fps;
      expect(frame(false, t)).toBeGreaterThan(14);
      for (const end = t + 0.5; t < end; t += 1 / fps) {
        frame(false, t);
      }
      expect(frame(false, t)).toBeGreaterThan(0);
      for (const end = t + 0.5; t < end; t += 1 / fps) {
        frame(false, t);
      }
      expect(frame(false, t)).toBe(0);
    }
  );

  it('pulling again starts a new puff without back-filling the pause', () => {
    const frame = scene();
    let t = 0;
    for (; t < 1; t += 1 / 60) {
      frame(true, t);
    }
    for (const end = t + 0.3; t < end; t += 1 / 60) {
      frame(false, t);
    }
    const drifting = frame(false, t);
    expect(drifting).toBeGreaterThan(0);
    expect(frame(true, t)).toBe(drifting + 1);
  });

  it('reduced motion shows a fixed plume only while the whistle is held', () => {
    const frame = scene();
    for (let t = 0; t < 1; t += 1 / 60) {
      frame(true, t);
    }
    expect(frame(true, 1, true)).toBe(18);
    expect(frame(false, 1, true)).toBe(0);
    expect(frame(false, 1)).toBe(0);
  });
});
