import { assign, createMachine, fromCallback } from 'xstate';

const METERS_PER_SECOND_PER_MPH = 0.44704;

const watchSpeed = fromCallback(({ sendBack }) => {
  const failed = (error?: GeolocationPositionError) => {
    sendBack({ type: 'GPS_FAILED', denied: error?.code === 1 });
  };

  try {
    const gps = navigator.geolocation;
    if (!gps) {
      failed();
      return;
    }
    const watchId = gps.watchPosition(
      ({ coords: { speed } }) => {
        const mph =
          speed !== null && Number.isFinite(speed) && speed >= 0
            ? speed / METERS_PER_SECOND_PER_MPH
            : null;
        sendBack({ type: 'SET_SPEED', mph });
      },
      failed,
      { enableHighAccuracy: true }
    );

    return () => gps.clearWatch(watchId);
  } catch {
    failed();
  }
});

// Arcade-scale motion in mph. A low notch settles at a lower cruising
// speed as resistance builds. Closing the throttle lets the train roll.
export function cruiseSpeed(notch: number) {
  return notch > 0 ? 60 * Math.sqrt(notch / 8) : 0;
}

export function nextSpeed(mph: number, notch: number, seconds: number) {
  const drag = 1.25 + (2.25 * mph) / 60;
  const acceleration =
    notch < 0 ? -10 : notch === 0 ? -drag : 6 * (notch / 8 - (mph / 60) ** 2);
  const next = Math.max(0, mph + acceleration * seconds);
  const target = cruiseSpeed(notch);
  // Snap the last fraction of a mph so the simulation can sleep at equilibrium.
  return Math.abs(next - target) < 0.1 ? target : next;
}

export const speedMachine = createMachine({
  types: {} as {
    context: { mph: number | null; notch: number; error: string | null };
    events:
      | { type: 'START_AUTO' }
      | { type: 'START_STATIC' }
      | { type: 'SET_SPEED'; mph: number | null }
      | { type: 'GPS_FAILED'; denied: boolean }
      | { type: 'THROTTLE'; notch: number }
      | { type: 'TICK'; seconds: number; powered: boolean };
  },
  id: 'speed',
  initial: 'static',
  context: { mph: 0, notch: 0, error: null },
  states: {
    auto: {
      entry: assign({ mph: null, notch: 0, error: null }),
      invoke: { src: watchSpeed },
      on: {
        SET_SPEED: { actions: assign({ mph: ({ event }) => event.mph }) },
        START_STATIC: {
          target: 'static',
          actions: assign({
            mph: ({ context }) => Math.min(60, context.mph ?? 0),
          }),
        },
        GPS_FAILED: {
          target: 'static',
          actions: assign({
            mph: 0,
            error: ({ event }) =>
              event.denied
                ? 'Location access denied. Using manual speed.'
                : 'GPS unavailable. Using manual speed.',
          }),
        },
      },
    },
    static: {
      on: {
        START_AUTO: 'auto',
        THROTTLE: {
          actions: assign({ notch: ({ event }) => event.notch, error: null }),
        },
        TICK: {
          actions: assign({
            mph: ({ context, event }) =>
              nextSpeed(
                context.mph ?? 0,
                event.powered ? context.notch : Math.min(0, context.notch),
                event.seconds
              ),
          }),
        },
      },
    },
  },
});
