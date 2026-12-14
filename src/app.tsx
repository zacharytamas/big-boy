import { useMachine } from '@xstate/react';
import { useEffect, useState, useCallback, useMemo } from 'react';

import { CabButton } from './components/cab-button';
import { Gauge } from './components/gauge';
import { Kaboom } from './components/kaboom';
import { RailWindow } from './components/rail-window';
import { Throttle } from './components/throttle';
import WhistleButton from './components/whistle-button';
import { bellMachine } from './machines/bell-machine';
import { cruiseSpeed, speedMachine } from './machines/speed-machine';
import { createTrain } from './sound/train';
import { useSound } from './sound/use-sound';
import { keepAwake } from './wake-lock';

type Train = ReturnType<typeof createTrain>;

// Events that let a page start audio.
const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

const Countdown = ({
  train,
  explode,
}: {
  train: Train;
  explode: () => void;
}) => {
  const [seconds, setSeconds] = useState(5);
  useEffect(() => {
    let remaining = 5;
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining) {
        setSeconds(remaining);
        if (remaining <= 3) {
          train.warning(remaining);
        }
      } else {
        window.clearInterval(timer);
        explode();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [train, explode]);
  return (
    <output>
      <strong className={seconds <= 3 ? 'danger' : ''}>
        Overload in {seconds}!
      </strong>
    </output>
  );
};

const Cab = ({ train, explode }: { train: Train; explode: () => void }) => {
  const [gpsLoad, setGpsLoad] = useState(66);
  const [pressure, setPressure] = useState(82);
  const changePressure = (value: number) => {
    setPressure(value);
    train.setPressure(value / 100);
  };
  const engine = useSound(train.engine);
  const whistle = useSound(train.whistle);
  const { state: engineState, start: startEngine } = engine;
  // The engine always runs. A gesture unlocks blocked audio or retries a failed load.
  useEffect(() => {
    if (engineState === 'off') {
      startEngine();
    }
    const wake = () => {
      train.unlock();
      if (engineState === 'error') {
        startEngine();
      }
    };
    for (const type of gestures) {
      document.addEventListener(type, wake, true);
    }
    return () => {
      for (const type of gestures) {
        document.removeEventListener(type, wake, true);
      }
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
    if (!simulate) {
      return;
    }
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
  const motion = moving ? 'Running' : 'Idling';
  const driving = () => {
    if (gps) {
      return `GPS · ${motion}`;
    }
    if (notch < 0) {
      return 'Brake applied';
    }
    if (notch === 0) {
      return moving ? 'Coasting' : 'Raise throttle';
    }
    return 'Running';
  };

  const sounds = [
    ['engine', engine],
    ['whistle', whistle],
  ] as const;
  const failed = sounds.find(([, sound]) => sound.state === 'error');
  const loading = sounds.find(([, sound]) => sound.state === 'loading');
  const message = error ?? (mph === null ? 'Waiting for GPS speed.' : null);
  const indicator = () => {
    if (fullSpeed && whistle.state === 'playing') {
      return <Countdown train={train} explode={explode} />;
    }
    if (failed) {
      return (
        <span role="alert">Could not play {failed[0]}. Tap to retry.</span>
      );
    }
    if (message) {
      return <output className="message">{message}</output>;
    }
    if (loading) {
      return <output className="message">Loading {loading[0]}…</output>;
    }
    return <span>{fullSpeed ? 'Hold whistle!' : driving()}</span>;
  };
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
          startSounding={() => whistle.start()}
          stopSounding={whistle.stop}
          tap={() => whistle.start(true)}
        />
        <div className="indicators">{indicator()}</div>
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
};
const App = () => {
  const train = useMemo(() => createTrain(), []);
  const [exploded, setExploded] = useState(false);
  useEffect(keepAwake, []);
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
};

export default App;
