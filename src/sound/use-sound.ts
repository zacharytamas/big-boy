import { useCallback, useEffect, useRef, useState } from 'react';

type Stop = () => void;
type Prepare = () => Promise<() => Stop>;

// A pending request owns its eventual playback. Release, retry and unmount
// invalidate that request even when decoding finishes later.
export const useSound = (prepare: Prepare) => {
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

  const start = useCallback(
    async (short = false) => {
      if (current.current) {
        return;
      }
      const request: { stop?: Stop } = {};
      current.current = request;
      setState('loading');
      try {
        const play = await prepare();
        if (current.current !== request) {
          return;
        }
        request.stop = play();
        setState('playing');
        if (short) {
          stop();
        }
      } catch {
        if (current.current === request) {
          current.current = null;
          setState('error');
        }
      }
    },
    [prepare, stop]
  );
  return {
    state,
    active: state === 'loading' || state === 'playing',
    start,
    stop,
  };
};
