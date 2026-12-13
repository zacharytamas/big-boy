import { createMachine, fromCallback } from 'xstate';

import { whistleSound } from '../sound/whistle';

const soundWhistle = fromCallback(() => {
  const loopStartId = whistleSound.play('loopStart');
  let activeId = loopStartId;
  let released = false;

  const startLoop = () => {
    if (!released) activeId = whistleSound.play('loop');
  };
  whistleSound.once('end', startLoop, loopStartId);

  return () => {
    released = true;
    whistleSound.off('end', startLoop, loopStartId);
    whistleSound.stop(activeId).play('loopEnd');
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
