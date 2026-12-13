import { useRef } from 'react';
import type { PointerEvent } from 'react';

export const Throttle = ({
  gps,
  value,
  onChange,
}: {
  gps: boolean;
  value: number;
  onChange: (value: number) => void;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const travel = useRef<HTMLSpanElement>(null);
  const handle = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; offset: number } | null>(null);
  const min = gps ? 0 : -1;
  const max = gps ? 100 : 8;
  const position = (max - value) / (max - min);
  const label = gps ? 'Engine load' : 'Throttle';
  const setting = () => {
    if (gps) {
      return `${value}%`;
    }
    if (value < 0) {
      return 'Brake';
    }
    return value === 0 ? 'Coast' : `Notch ${value}`;
  };
  const move = (event: PointerEvent<HTMLSpanElement>) => {
    const held = drag.current;
    if (!held || held.id !== event.pointerId) {
      return;
    }
    const track = travel.current?.getBoundingClientRect();
    if (!track?.height) {
      return;
    }
    const fraction = (event.clientY - held.offset - track.top) / track.height;
    const next = Math.round(max - fraction * (max - min));
    onChange(Math.max(min, Math.min(max, next)));
  };

  const release = (event: PointerEvent<HTMLSpanElement>) => {
    if (drag.current?.id === event.pointerId) {
      drag.current = null;
    }
  };

  return (
    <label className="lever">
      <span>{label}</span>
      <span
        className="gate"
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current) {
            return;
          }
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          input.current?.focus({ preventScroll: true });
          // Keep the grab point on the handle. A tap elsewhere jumps to that notch.
          const grip = handle.current?.getBoundingClientRect();
          const offset =
            grip && event.target === handle.current
              ? event.clientY - (grip.top + grip.height / 2)
              : 0;
          drag.current = { id: event.pointerId, offset };
          move(event);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <span className="slot" />
        <span className="marks">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
        <span ref={travel} className="travel">
          <span
            ref={handle}
            className="grip"
            style={{ top: `${position * 100}%` }}
          />
        </span>
        <input
          ref={input}
          type="range"
          aria-label={label}
          aria-orientation="vertical"
          aria-valuetext={setting()}
          min={min}
          max={max}
          step="1"
          value={value}
          onChange={(e) => onChange(e.target.valueAsNumber)}
        />
      </span>
      <span className="setting">{setting()}</span>
    </label>
  );
};
