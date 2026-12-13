import { createMachine, fromCallback } from 'xstate';

import { bellSound } from '../sound/bell';

const ringBell = fromCallback(() => {
  const id = bellSound.play();

  return () => {
    const remaining = bellSound.duration() - bellSound.seek(id);
    bellSound
      .loop(false, id)
      .fade(1, 0, remaining * 1000, id)
      .once('fade', () => bellSound.stop(id), id);
  };
});

export const bellMachine = createMachine({
  types: {} as { events: { type: 'RING' } | { type: 'STOP' } },
  id: 'bell',
  initial: 'not-ringing',
  states: {
    'not-ringing': {
      on: { RING: 'ringing' },
    },
    ringing: {
      invoke: { src: ringBell },
      on: { STOP: 'not-ringing' },
    },
  },
});
