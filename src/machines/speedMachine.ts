import { assign, createMachine, fromCallback } from 'xstate';

/**
 * The speed is denominated in meters per second but is shown to the user in MPH.
 * When the user adjusts the speed manually, they expect to adjust according to the
 * unit they are seeing so this ratio allows us to adjust the underlying value
 * accordingly.
 */
const MILES_PER_HOUR_IN_METERS_PER_SECOND = 0.44704;
/** The default speed of the locomotive in meters per second. This is about 45 MPH. */
const DEFAULT_SPEED = 20.5;

const watchSpeed = fromCallback(({ sendBack }) => {
  const watchId = navigator.geolocation.watchPosition(
    ({ coords }) => {
      if (coords.speed) {
        sendBack({ type: 'SET_SPEED', speed: coords.speed });
      }
    },
    null,
    { enableHighAccuracy: true }
  );

  return () => navigator.geolocation.clearWatch(watchId);
});

export const speedMachine = createMachine({
  types: {} as {
    context: { speed: number };
    events:
      | { type: 'START_AUTO' }
      | { type: 'START_STATIC' }
      | { type: 'SET_SPEED'; speed: number }
      | { type: 'MANUAL_SPEED_INCREASE' }
      | { type: 'MANUAL_SPEED_DECREASE' };
  },
  id: 'speed',
  initial: 'static',
  context: { speed: DEFAULT_SPEED },
  on: { START_AUTO: '.auto', START_STATIC: '.static' },
  states: {
    auto: {
      invoke: { src: watchSpeed },
      on: {
        SET_SPEED: { actions: assign({ speed: ({ event }) => event.speed }) },
      },
    },
    static: {
      on: {
        MANUAL_SPEED_INCREASE: {
          actions: assign({
            speed: ({ context }) =>
              context.speed + MILES_PER_HOUR_IN_METERS_PER_SECOND,
          }),
        },
        MANUAL_SPEED_DECREASE: {
          actions: assign({
            speed: ({ context }) =>
              context.speed - MILES_PER_HOUR_IN_METERS_PER_SECOND,
          }),
        },
      },
    },
  },
});
