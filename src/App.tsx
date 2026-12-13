import { useEffect, useState, useCallback } from 'react';
import { useMachine } from '@xstate/react';
import { Kaboom } from './components/Kaboom';
import { CabButton } from './components/CabButton';
import { RailWindow } from './components/RailWindow';
import { Gauge } from './components/Gauge';
import { Throttle } from './components/Throttle';
import WhistleButton from './components/WhistleButton';
import { bellMachine } from './machines/bellMachine';
import { cruiseSpeed, speedMachine } from './machines/speedMachine';
import { createTrain } from './sound/train';
import { useSound } from './sound/useSound';

function App() {
  const [train] = useState(createTrain);
  const [exploded, setExploded] = useState(false);
  useEffect(() => train.close, [train]);
  const explode = useCallback(() => {
    train.setPressure(0.82);
    train.blowout();
    setExploded(true);
  }, [train]);
  return exploded ? (
    <Kaboom repair={() => setExploded(false)} />
  ) : (
    <Cab train={train} explode={explode} />
  );
}

type Train = ReturnType<typeof createTrain>;

// Events that let a page start audio.
const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

function Countdown({ train, explode }: { train: Train; explode(): void }) {
  const [seconds, setSeconds] = useState(5);
  useEffect(() => {
    let remaining = 5;
    const timer = window.setInterval(() => {
      remaining--;
      if (!remaining) {
        window.clearInterval(timer);
        explode();
      } else {
        setSeconds(remaining);
        if (remaining <= 3) train.warning(remaining);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [train, explode]);
  return (
    <strong className={seconds <= 3 ? 'danger' : ''} role="status">
      Overload in {seconds}!
    </strong>
  );
}

function Cab({ train, explode }: { train: Train; explode(): void }) {
  const [gpsLoad, setGpsLoad] = useState(66);
  const [pressure, setPressure] = useState(82);
  function changePressure(value: number) {
    setPressure(value);
    train.setPressure(value / 100);
  }
  const engine = useSound(train.engine);
  const whistle = useSound(train.whistle);
  const { state: engineState, start: startEngine } = engine;
  // The engine always runs. A gesture unlocks blocked audio or retries a failed load.
  useEffect(() => {
    if (engineState === 'off') void startEngine();
    function wake() {
      train.unlock();
      if (engineState === 'error') void startEngine();
    }
    for (const type of gestures) document.addEventListener(type, wake, true);
    return () => {
      for (const type of gestures)
        document.removeEventListener(type, wake, true);
    };
  }, [train, engineState, startEngine]);

  const [bell, sendBell] = useMachine(bellMachine);
  const ringing = bell.matches('ringing');
  const [speed, send] = useMachine(speedMachine);
  const gps = speed.matches('auto');
  const { mph, notch, error } = speed.context;
  const fullSpeed = !gps && notch === 8 && mph === cruiseSpeed(8);
  const moving = (mph ?? 0) >= 1;
  const simulate = !gps && mph !== cruiseSpeed(notch);
  useEffect(() => {
    if (!simulate) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      // A suspended tab should not jump straight to top speed when reopened.
      send({
        type: 'TICK',
        seconds: Math.min(0.25, (now - last) / 1000),
      });
      last = now;
    }, 50);
    return () => window.clearInterval(timer);
  }, [simulate, send]);
  const load = gps ? gpsLoad / 100 : Math.max(0, notch) / 8;
  useEffect(() => train.setMotion(mph ?? 0, load), [train, mph, load]);
  const steam = Math.round(
    300 - 22 * load - (whistle.active ? pressure * 0.42 : 0)
  );
  const driving = gps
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
  ] as const;
  const failed = sounds.find(([, sound]) => sound.state === 'error');
  const loading = sounds.find(([, sound]) => sound.state === 'loading');
  const message = error ?? (mph === null ? 'Waiting for GPS speed.' : null);
  return (
    <main aria-label="Big Boy" className="cab">
      <div className="panel">
        <RailWindow mph={mph ?? 0} load={load} whistling={whistle.active} />
        <Gauge value={mph} />
        <Throttle
          gps={gps}
          value={gps ? gpsLoad : notch}
          onChange={(value) =>
            gps ? setGpsLoad(value) : send({ type: 'THROTTLE', notch: value })
          }
        />
        <section className="steam" aria-label="Simulated boiler pressure">
          <Gauge boiler value={steam} />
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
          {fullSpeed && whistle.state === 'playing' ? (
            <Countdown train={train} explode={explode} />
          ) : failed ? (
            <span role="alert">Could not play {failed[0]}. Tap to retry.</span>
          ) : message ? (
            <span role="status">{message}</span>
          ) : loading ? (
            <span role="status">Loading {loading[0]}…</span>
          ) : (
            <span>{fullSpeed ? 'Hold whistle!' : driving}</span>
          )}
        </div>
        <footer>
          <CabButton
            name="Bell"
            active={ringing}
            status={ringing ? 'Ringing' : 'Not Ringing'}
            onClick={() => sendBell({ type: ringing ? 'STOP' : 'RING' })}
          />
          <CabButton
            name="GPS"
            active={gps}
            status={gps ? 'Following GPS speed' : 'Manual speed'}
            onClick={() => send({ type: gps ? 'START_STATIC' : 'START_AUTO' })}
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
