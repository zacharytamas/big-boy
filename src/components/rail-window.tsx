import { useEffect, useRef, useState } from 'react';

import { driverTurnsPerSecond } from '../drivers';
import { createScene } from './draw-train';
import type { Motion } from './draw-train';

// The landscape cab layout in index.css, the only one with room to expand.
const landscape = '(min-width: 550px) and (orientation: landscape)';

export const RailWindow = ({ mph, whistling, load }: Motion) => {
  const toggle = useRef<HTMLButtonElement>(null);
  const panorama = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) {
      return;
    }
    const view = panorama.current;
    const layout = window.matchMedia?.(landscape);
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (document.activeElement === view) {
        toggle.current?.focus();
      }
      setExpanded(false);
    };
    const leave = () => {
      if (!layout?.matches) {
        setExpanded(false);
      }
    };
    document.addEventListener('keydown', escape);
    layout?.addEventListener('change', leave);
    return () => {
      document.removeEventListener('keydown', escape);
      layout?.removeEventListener('change', leave);
    };
  }, [expanded]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const update = useRef<(motion: Motion) => void>(undefined);
  useEffect(() => {
    const image = new Image();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let state: Motion;
    let draw: ReturnType<typeof createScene> | undefined;
    let frame = 0;
    let last = 0;
    let time = 0;
    let turns = 0;
    const tick = (now: number) => {
      frame = 0;
      if (!draw) {
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      // The engine always runs, so the plume animates unless motion is reduced.
      const moving = !reduced?.matches;
      if (state.mph > 0 || dt >= 1 / 30 || !moving || !last) {
        if (moving && last) {
          turns += dt * driverTurnsPerSecond(state.mph);
          time += dt;
        }
        draw(moving ? state : { ...state, mph: 0 }, turns, time, !moving);
        last = moving ? now : 0;
      }
      if (moving) {
        schedule();
      }
    };
    const schedule = () => {
      if (!frame && draw) {
        frame = requestAnimationFrame(tick);
      }
    };
    update.current = (motion) => {
      const changed =
        !state ||
        state.whistling !== motion.whistling ||
        state.load !== motion.load;
      state = motion;
      if (changed || !reduced?.matches) {
        schedule();
      }
    };
    reduced?.addEventListener('change', schedule);
    const onLoad = () => {
      const ctx = canvas.current?.getContext('2d');
      if (ctx) {
        draw = createScene(ctx, image);
      }
      schedule();
    };
    image.addEventListener('load', onLoad);
    image.src = '/big-boy.png';
    return () => {
      image.removeEventListener('load', onLoad);
      reduced?.removeEventListener('change', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => {
    update.current?.({ mph, whistling, load });
  }, [mph, whistling, load]);
  return (
    <header className={expanded ? 'expanded' : undefined}>
      <h1 className="sr-only">Big Boy 4014</h1>
      <section
        ref={panorama}
        className="panorama"
        tabIndex={expanded ? 0 : undefined}
        aria-label="Locomotive panorama"
      >
        <canvas ref={canvas} width="1000" height="562" aria-hidden="true" />
      </section>
      <button
        ref={toggle}
        type="button"
        aria-label={
          expanded ? 'Restore cab controls' : 'Expand locomotive view'
        }
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d={
              expanded
                ? 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3'
                : 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'
            }
          />
        </svg>
      </button>
    </header>
  );
};
