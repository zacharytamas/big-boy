import { useCallback, useId, useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';

interface WhistleButtonProps {
  sounding: boolean;
  startSounding: () => void;
  stopSounding: () => void;
  tap: () => void;
  pressure: number;
  changePressure: (value: number) => void;
}

const WhistleButton = ({
  sounding,
  startSounding,
  stopSounding,
  tap,
  pressure,
  changePressure,
}: WhistleButtonProps) => {
  const description = useId();
  const drag = useRef({ y: 0, pressure: 0 });
  const held = useRef<number | 'Enter' | ' ' | null>(null);

  const release = useCallback(() => {
    if (held.current === null) {
      return;
    }
    held.current = null;
    stopSounding();
  }, [stopSounding]);

  const releasePointer = (event: PointerEvent<HTMLButtonElement>) => {
    if (held.current === event.pointerId) {
      release();
    }
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        release();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', release);
    window.addEventListener('pagehide', release);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', release);
      window.removeEventListener('pagehide', release);
    };
  }, [release]);

  return (
    <button
      type="button"
      aria-label="Whistle"
      aria-pressed={sounding}
      className="whistle"
      aria-describedby={description}
      onPointerDown={(event) => {
        if (event.button !== 0 || held.current !== null) {
          return;
        }
        event.currentTarget.setPointerCapture?.(event.pointerId);
        held.current = event.pointerId;
        drag.current = { y: event.clientY, pressure };
        startSounding();
      }}
      onPointerMove={(event) => {
        if (held.current !== event.pointerId) {
          return;
        }
        const value =
          drag.current.pressure + (event.clientY - drag.current.y) * 0.55;
        changePressure(Math.max(5, Math.min(100, Math.round(value))));
      }}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onLostPointerCapture={releasePointer}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          changePressure(
            Math.min(
              100,
              Math.max(5, pressure + (event.key === 'ArrowUp' ? 5 : -5))
            )
          );
          return;
        }
        if (event.key !== 'Enter' && event.key !== ' ') {
          return;
        }
        event.preventDefault();
        if (event.repeat || held.current !== null) {
          return;
        }
        held.current = event.key;
        startSounding();
      }}
      onKeyUp={(event) => {
        if (held.current === event.key) {
          release();
        }
      }}
      onBlur={() => {
        if (typeof held.current === 'string') {
          release();
        }
      }}
      onClick={(event) => {
        if (event.detail === 0 && held.current === null) {
          tap();
        }
      }}
    >
      <span className="channel">
        <span
          className="pull"
          style={{
            transform: sounding
              ? `translateY(${5 + pressure * 0.14}%)`
              : undefined,
          }}
        >
          <span className="rope" />
          <span className="handle" />
        </span>
        <span className="anchor" />
        <span className="arrow">↓</span>
      </span>
      <span id={description} hidden>
        Hold and pull down for more steam. Use the arrow keys to adjust the
        valve.
      </span>
      <span>Whistle</span>
      <span className="setting">{sounding ? `${pressure}%` : 'Pull'}</span>
    </button>
  );
};

export default WhistleButton;
