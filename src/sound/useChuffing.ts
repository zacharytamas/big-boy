import { Howl } from 'howler';
import { useEffect, useRef } from 'react';

const ENGINE_VOLUME = 0.7;
const chuffing = new Howl({ src: ['chuff-2.mp3'], loop: true, volume: 0 });

export function useChuffing(mph: number | null) {
  const active = useRef<number | null>(null);
  const fading = useRef<number | null>(null);
  const playing = mph !== null;
  const rate = Math.max(0.8, Math.min((mph ?? 0) / 47, 1.3));

  const latestRate = useRef(rate);

  useEffect(() => {
    latestRate.current = rate;
    if (active.current !== null) chuffing.rate(rate, active.current);
  }, [rate]);

  useEffect(() => {
    if (!playing) return;

    if (fading.current !== null) {
      chuffing.stop(fading.current);
      fading.current = null;
    }
    const id = chuffing.play();
    let cancelled = false;
    const start = () => {
      if (cancelled) {
        chuffing.stop(id);
        return;
      }
      active.current = id;
      chuffing.rate(latestRate.current, id);
      chuffing.fade(0, ENGINE_VOLUME, 250, id);
    };
    if (chuffing.playing(id)) start();
    else chuffing.once('play', start, id);

    return () => {
      cancelled = true;
      if (active.current !== id) return;
      active.current = null;
      const volume = chuffing.volume(id);
      if (typeof volume !== 'number' || volume === 0) {
        chuffing.stop(id);
        return;
      }
      fading.current = id;
      chuffing.fade(volume, 0, 1000, id);
      chuffing.once(
        'fade',
        () => {
          if (fading.current === id) {
            chuffing.stop(id);
            fading.current = null;
          }
        },
        id
      );
    };
  }, [playing]);
}
