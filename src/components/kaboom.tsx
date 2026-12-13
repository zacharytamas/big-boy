import { useEffect, useRef } from 'react';

import { animateBlast } from './blast';

import './kaboom.css';

export const Kaboom = ({ repair }: { repair: () => void }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) {
      return animateBlast(canvas.current);
    }
  }, []);
  return (
    <main className="kaboom" aria-label="Boiler explosion">
      <canvas ref={canvas} aria-hidden="true" />
      <div>
        <h2>Boiler failure</h2>
        <button
          type="button"
          autoFocus
          onKeyDown={(e) => {
            if (e.repeat) {
              e.preventDefault();
            }
          }}
          onClick={repair}
        >
          Fix the train!
        </button>
      </div>
    </main>
  );
};
