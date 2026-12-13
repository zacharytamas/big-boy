import cn from 'classnames';
import { useCallback, useEffect, useRef, type PointerEvent } from 'react';

interface WhistleButtonProps {
  sounding: boolean;
  startSounding(): void;
  stopSounding(): void;
}

export default function WhistleButton({
  sounding,
  startSounding,
  stopSounding,
}: WhistleButtonProps) {
  const held = useRef<number | 'Enter' | ' ' | null>(null);

  const release = useCallback(() => {
    if (held.current === null) return;
    held.current = null;
    stopSounding();
  }, [stopSounding]);

  function releasePointer(event: PointerEvent<HTMLButtonElement>) {
    if (held.current === event.pointerId) release();
  }

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) release();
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
      className={cn(
        'cursor-pointer touch-none rounded-lg border p-4 text-center text-2xl font-bold select-none',
        { 'bg-red-700 text-white': sounding }
      )}
      onPointerDown={(event) => {
        if (event.button !== 0 || held.current !== null) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        held.current = event.pointerId;
        startSounding();
      }}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onLostPointerCapture={releasePointer}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (event.repeat || held.current !== null) return;
        held.current = event.key;
        startSounding();
      }}
      onKeyUp={(event) => {
        if (held.current === event.key) release();
      }}
      onBlur={() => {
        if (typeof held.current === 'string') release();
      }}
      onClick={(event) => {
        if (event.detail === 0 && held.current === null) {
          startSounding();
          stopSounding();
        }
      }}
    >
      WHISTLE
    </button>
  );
}
