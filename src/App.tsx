import { useEffect, useState } from 'react';
import { useMachine } from '@xstate/react';
import { CabButton } from './components/CabButton';
import { Gauge } from './components/Gauge';
import { Throttle } from './components/Throttle';
import WhistleButton from './components/WhistleButton';
import { bellMachine } from './machines/bellMachine';
import { cruiseSpeed, speedMachine } from './machines/speedMachine';
import { createTrain } from './sound/train';
import { useSound } from './sound/useSound';

function App() {
  const [train] = useState(createTrain);
  const [gpsLoad, setGpsLoad] = useState(66);
  const [pressure, setPressure] = useState(82);
  function changePressure(value: number) {
    setPressure(value);
    train.setPressure(value / 100);
  }
  const engine = useSound(train.engine);
  const whistle = useSound(train.whistle);
  const bail = useSound(train.bail);
  useEffect(() => train.close, [train]);
  const [bell, sendBell] = useMachine(bellMachine);
  const ringing = bell.matches('ringing');
  const [speed, send] = useMachine(speedMachine);
  const gps = speed.matches('auto');
  const { mph, notch, error } = speed.context;
  const powered = engine.state === 'playing';
  const moving = (mph ?? 0) >= 1;
  const simulate = !gps && mph !== cruiseSpeed(powered ? notch : 0);
  useEffect(() => {
    if (!simulate) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      // A suspended tab should not jump straight to top speed when reopened.
      send({
        type: 'TICK',
        seconds: Math.min(0.25, (now - last) / 1000),
        powered,
      });
      last = now;
    }, 50);
    return () => window.clearInterval(timer);
  }, [simulate, powered, send]);
  const load = gps ? gpsLoad / 100 : Math.max(0, notch) / 8;
  useEffect(() => train.setMotion(mph ?? 0, load), [train, mph, load]);
  const steam = powered
    ? Math.round(300 - 22 * load - (whistle.active ? pressure * 0.42 : 0))
    : 0;
  const driving = !powered
    ? 'Start engine'
    : gps
      ? 'GPS · ' + (moving ? 'Running' : 'Idling')
      : notch < 0
        ? 'Brake applied'
        : notch === 0
          ? moving
            ? 'Coasting'
            : 'Raise throttle'
          : 'Running';
  const sounds = [
    ['engine', engine],
    ['whistle', whistle],
    ['brake release', bail],
  ] as const;
  const failed = sounds.find(([, sound]) => sound.state === 'error');
  const loading = sounds.find(([, sound]) => sound.state === 'loading');
  const message = error ?? (mph === null ? 'Waiting for GPS speed.' : null);
  return (
    <main aria-label="Big Boy" className="cab">
      <div className="panel">
        <header>
          <span>U. P.</span>
          <h1>
            <span className="sr-only">Big Boy </span>4014
          </h1>
          <span>R. R.</span>
        </header>
        <Gauge value={mph} />
        <div className="modes" role="group" aria-label="Speed control">
          <button
            type="button"
            aria-pressed={!gps}
            onClick={() => send({ type: 'START_STATIC' })}
          >
            Manual
          </button>
          <button
            type="button"
            aria-label="Automatic speed"
            aria-pressed={gps}
            onClick={() => send({ type: 'START_AUTO' })}
          >
            GPS
          </button>
        </div>
        <Throttle
          gps={gps}
          value={gps ? gpsLoad : notch}
          onChange={(value) =>
            gps ? setGpsLoad(value) : send({ type: 'THROTTLE', notch: value })
          }
        />
        <section className="steam" aria-label="Simulated boiler pressure">
          <Gauge boiler value={steam} />
          <span>Boiler</span>
          <span className="setting" aria-hidden="true">
            {steam} PSI
          </span>
        </section>
        <WhistleButton
          sounding={whistle.active}
          pressure={pressure}
          changePressure={changePressure}
          startSounding={() => void whistle.start()}
          stopSounding={whistle.stop}
          tap={() => void whistle.start(true)}
        />
        <div className="indicators">
          {failed ? (
            <span role="alert">Could not play {failed[0]}. Tap to retry.</span>
          ) : message ? (
            <span role="status">{message}</span>
          ) : loading ? (
            <span role="status">Loading {loading[0]}…</span>
          ) : (
            <span>{driving}</span>
          )}
        </div>
        <footer>
          <CabButton
            name="Engine"
            active={engine.active}
            onClick={engine.toggle}
            status={
              !engine.active ? 'Not Running' : moving ? 'Running' : 'Idling'
            }
          />
          <CabButton
            name="Bell"
            active={ringing}
            status={ringing ? 'Ringing' : 'Not Ringing'}
            onClick={() => sendBell({ type: ringing ? 'STOP' : 'RING' })}
          />
          <CabButton
            name="Bail off"
            active={bail.active}
            onClick={bail.toggle}
          />
        </footer>
        <i className="bolt" />
        <i className="bolt" />
        <i className="bolt" />
        <i className="bolt" />
      </div>
    </main>
  );
}
export default App;
