import { useState } from 'react';

import { useMachine } from '@xstate/react';

import BellButton from './components/BellButton';
import EngineButton from './components/EngineButton';
import WhistleButton from './components/WhistleButton';
import { bellMachine } from './machines/bellMachine';
import { speedMachine } from './machines/speedMachine';
import { whistleMachine } from './machines/whistleMachine';
import { useChuffing } from './sound/useChuffing';
import SpeedControlPanel from './components/SpeedControlPanel';

function App() {
  const [engineOn, setEngineOn] = useState(false);

  const [bell, sendBellMachine] = useMachine(bellMachine);
  const bellIsRinging = bell.matches('ringing');

  const [speed, sendSpeedMachine] = useMachine(speedMachine);

  const [whistle, sendWhistleMachine] = useMachine(whistleMachine);

  const mph = speed.context.mph;
  const moving = mph !== null && mph >= 1;
  useChuffing(engineOn && moving ? mph : null);

  return (
    <main aria-label="Big Boy" className="mx-auto max-w-xl">
      <div className="p-4">
        <div className="flex flex-col space-y-4">
          <SpeedControlPanel
            speedMachine={speed}
            decreaseSpeed={() =>
              sendSpeedMachine({ type: 'MANUAL_SPEED_DECREASE' })
            }
            increaseSpeed={() =>
              sendSpeedMachine({ type: 'MANUAL_SPEED_INCREASE' })
            }
            toggleAuto={() => {
              sendSpeedMachine({
                type: speed.matches('auto') ? 'START_STATIC' : 'START_AUTO',
              });
            }}
          />

          {speed.context.error || speed.context.mph === null ? (
            <p role="status">
              {speed.context.error ??
                'Waiting for GPS speed. Tap ✨ for manual speed.'}
            </p>
          ) : null}

          <EngineButton
            active={engineOn}
            moving={moving}
            toggleEngine={() => {
              setEngineOn((val) => !val);
            }}
          />

          <BellButton
            ringing={bellIsRinging}
            toggleRinging={() => {
              sendBellMachine({ type: bellIsRinging ? 'STOP' : 'RING' });
            }}
          />

          <WhistleButton
            sounding={whistle.matches('sounding')}
            startSounding={() => sendWhistleMachine({ type: 'START' })}
            stopSounding={() => sendWhistleMachine({ type: 'STOP' })}
          />
        </div>
      </div>
    </main>
  );
}

export default App;
