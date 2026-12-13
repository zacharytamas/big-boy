import { useCallback, useEffect, useRef, useState } from 'react';

type Stop = () => void;
type Prepare = () => Promise<(done: () => void) => Stop>;

// A pending request owns its eventual playback. Release, retry and unmount
// invalidate that request even when decoding finishes later.
export function useSound(prepare: Prepare) {
  const current = useRef<{ stop?: Stop } | null>(null);
  const [state, setState] = useState<'off' | 'loading' | 'playing' | 'error'>(
    'off'
  );
  const cancel = useCallback(() => {
    const request = current.current;
    current.current = null;
    request?.stop?.();
  }, []);
  const stop = useCallback(() => {
    cancel();
    setState('off');
  }, [cancel]);
  useEffect(() => cancel, [cancel]);

  async function start(short = false) {
    if (current.current) return;
    const request: { stop?: Stop } = {};
    current.current = request;
    setState('loading');
    try {
      const play = await prepare();
      if (current.current !== request) return;
      request.stop = play(() => {
        if (current.current === request) {
          current.current = null;
          setState('off');
        }
      });
      setState('playing');
      if (short) stop();
    } catch {
      if (current.current === request) {
        current.current = null;
        setState('error');
      }
    }
  }
  return {
    toggle: () => (current.current ? stop() : void start()),
    state,
    active: state === 'loading' || state === 'playing',
    start,
    stop,
  };
}
