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

export const speedMachine = createMachine({
  types: {} as {
    context: { mph: number | null; error: string | null };
    events:
      | { type: 'START_AUTO' }
      | { type: 'START_STATIC' }
      | { type: 'SET_SPEED'; mph: number | null }
      | { type: 'GPS_FAILED'; denied: boolean }
      | { type: 'MANUAL_SPEED_INCREASE' }
      | { type: 'MANUAL_SPEED_DECREASE' };
  },
  id: 'speed',
  initial: 'static',
  context: { mph: 45, error: null },
  states: {
    auto: {
      entry: assign({ mph: null, error: null }),
      invoke: { src: watchSpeed },
      on: {
        SET_SPEED: { actions: assign({ mph: ({ event }) => event.mph }) },
        START_STATIC: {
          target: 'static',
          actions: assign({
            mph: ({ context }) => Math.floor(context.mph ?? 0),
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
        MANUAL_SPEED_INCREASE: {
          actions: assign({ mph: ({ context }) => (context.mph ?? 0) + 1 }),
        },
        MANUAL_SPEED_DECREASE: {
          actions: assign({
            mph: ({ context }) => Math.max(0, (context.mph ?? 0) - 1),
          }),
        },
      },
    },
  },
});
