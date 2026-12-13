import { createMachine, fromCallback } from 'xstate';

import { whistleSound } from '../sound/whistle';

const soundWhistle = fromCallback(() => {
  const loopStartId = whistleSound.play('loopStart');
  let loopId: number;

  whistleSound.once(
    'end',
    () => {
      loopId = whistleSound.play('loop');
    },
    loopStartId
  );

  return () => {
    whistleSound.stop(loopId).play('loopEnd');
  };
});

export const whistleMachine = createMachine({
  types: {} as { events: { type: 'START' } | { type: 'STOP' } },
  id: 'whistle',
  initial: 'idle',
  states: {
    idle: {
      on: { START: 'sounding' },
    },
    sounding: {
      invoke: { src: soundWhistle },
      on: { STOP: 'idle' },
    },
  },
});
