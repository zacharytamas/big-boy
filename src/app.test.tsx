import { act, fireEvent, render, screen } from '@testing-library/react';
import { Howl } from 'howler';
import { beforeEach, describe, expect, onTestFinished, it, vi } from 'vitest';

import App from './app';
import { blowout, warning } from './sound/blowout';
import { startEngine } from './sound/engine';
import { createMixer } from './sound/mixer';
import { pullWhistle } from './sound/whistle';

vi.mock(import('howler'));
vi.mock(import('./components/blast'));
vi.mock(import('./sound/blowout'));

vi.mock(import('./sound/engine'));
vi.mock(import('./sound/whistle'));
vi.mock(import('./sound/mixer'));

const advance = vi.fn<ReturnType<typeof startEngine>['advance']>();
const stop = vi.fn<ReturnType<typeof startEngine>['stop']>();
const release = vi.fn<ReturnType<typeof pullWhistle>['release']>();
const pressure = vi.fn<ReturnType<typeof pullWhistle>['pressure']>();
const fetchSample = vi.fn<typeof fetch>(() =>
  Promise.resolve(new Response(new ArrayBuffer(1)))
);

const setThrottle = (notch: number) => {
  fireEvent.change(screen.getByRole('slider', { name: 'Throttle' }), {
    target: { value: String(notch) },
  });
};

const roll = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const enableFakeClock = () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
};

const mockGeolocation = () => {
  const watchPosition = vi
    .fn<
      (
        update: (position: { coords: { speed: number | null } }) => void,
        fail: (error: { code: number }) => void
      ) => number
    >()
    .mockReturnValue(42);
  const clearWatch = vi.fn<Geolocation['clearWatch']>();
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition, clearWatch },
  });
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
  });
  return { watchPosition, clearWatch };
};

const settle = () => act(() => Promise.resolve());

const interact = (action: () => void) =>
  act(() => {
    action();
    return Promise.resolve();
  });

const holdAtFullSpeed = async () => {
  enableFakeClock();
  render(<App />);
  await settle();
  fireEvent.click(screen.getByText('Bell'));
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  const hold = () =>
    interact(() => fireEvent.pointerDown(whistle, { pointerId: 1 }));
  setThrottle(8);
  await hold();
  roll(45_000);
  return { whistle, hold };
};

const restartCountdown = async () => {
  const { whistle, hold } = await holdAtFullSpeed();
  roll(4000);
  fireEvent.pointerUp(whistle, { pointerId: 1 });
  roll(2000);
  await hold();
  roll(4000);
  setThrottle(7);
  roll(2000);
  setThrottle(8);
  roll(45_000);
  vi.mocked(warning).mockClear();
};

const renderThrottle = () => {
  const { container } = render(<App />);
  const gate = container.querySelector('.gate');
  const grip = container.querySelector('.grip');
  const track = container.querySelector('.travel');
  if (!(gate && grip && track)) {
    throw new Error('Missing throttle controls');
  }
  const throttle = screen.getByRole('slider', { name: 'Throttle' });
  const capture = vi.fn<Element['setPointerCapture']>();
  Object.defineProperty(gate, 'setPointerCapture', { value: capture });
  vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(20, 100, 100, 180)
  );
  vi.spyOn(grip, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(20, 250, 100, 60)
  );
  const finger = { pointerId: 3, pointerType: 'touch', clientX: 25 };
  return { gate, grip, throttle, capture, finger };
};

const stubAudioContext = (state: 'running' | 'suspended') => {
  const resume = vi.fn<AudioContext['resume']>().mockResolvedValue(undefined);
  vi.stubGlobal(
    'AudioContext',
    class {
      currentTime = state === 'running' ? 1 : 0;
      state = state;
      resume = resume;
      decodeAudioData = vi.fn<() => Promise<object>>().mockResolvedValue({});
      close = vi.fn<AudioContext['close']>();
    }
  );
  return resume;
};

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'visibilityState');
  });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

const mockWakeLock = () => {
  type Lock = Pick<WakeLockSentinel, 'released' | 'release'>;
  const sentinels: { released: boolean; release: Lock['release'] }[] = [];
  const grants: (() => void)[] = [];
  const request = vi.fn<() => Promise<Lock>>(() => {
    const sentinel = {
      released: false,
      release: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    };
    const pending = Promise.withResolvers<typeof sentinel>();
    sentinels.push(sentinel);
    grants.push(() => pending.resolve(sentinel));
    return pending.promise;
  });
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request },
  });
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'wakeLock');
  });
  const grant = () =>
    act(async () => {
      for (const resolve of grants.splice(0)) {
        resolve();
      }
      await Promise.resolve();
    });
  return { request, sentinels, grant };
};

describe('Big Boy', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchSample);
    stubAudioContext('running');
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    vi.mocked(createMixer).mockImplementation(
      (ctx) => ({ ctx }) as ReturnType<typeof createMixer>
    );
    vi.mocked(startEngine).mockReturnValue({ advance, stop });
    vi.mocked(pullWhistle).mockReturnValue({ release, pressure });
    vi.mocked(Howl.prototype.play).mockReturnValue(7);

    vi.mocked(Howl.prototype.loop).mockReturnThis();
    vi.mocked(Howl.prototype.fade).mockReturnThis();
    vi.mocked(Howl.prototype.stop).mockReturnThis();
  });

  it('describes the cab switches and whistle controls', () => {
    render(<App />);
    expect(
      screen.getByRole('button', { name: 'Bell' })
    ).toHaveAccessibleDescription('Not Ringing');
    expect(
      screen.getByRole('button', { name: 'GPS' })
    ).toHaveAccessibleDescription('Manual speed');
    expect(
      screen.getByRole('button', { name: 'Whistle' })
    ).toHaveAccessibleDescription(
      'Hold and pull down for more steam. Use the arrow keys to adjust the valve.'
    );
  });

  it('manual throttle builds speed over time and coasts with no exhaust', async () => {
    enableFakeClock();
    render(<App />);
    expect(screen.getByText('0 mph')).toBeInTheDocument();
    await settle();
    setThrottle(8);
    expect(screen.getByText('0 mph')).toBeInTheDocument();
    roll(2000);
    expect(screen.getByText('11 mph')).toBeInTheDocument();
    setThrottle(0);
    roll(1000);
    expect(screen.getByText('10 mph')).toBeInTheDocument();
    expect(advance).toHaveBeenLastCalledWith(1, 1.09, expect.any(Number), 0);
  });

  it('brakes a coasting train to a stop without restarting the engine', async () => {
    enableFakeClock();
    render(<App />);
    await settle();
    setThrottle(8);
    roll(2000);
    setThrottle(0);
    roll(1000);
    setThrottle(-1);
    roll(1300);
    expect(screen.getByText('0 mph')).toBeInTheDocument();
    expect(screen.getByText('Brake applied')).toBeInTheDocument();
    expect(startEngine).toHaveBeenCalledOnce();
  });

  it('automatic speed follows GPS until the user returns to manual control', () => {
    const { watchPosition, clearWatch } = mockGeolocation();
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    expect(screen.queryByLabelText('Throttle')).toBeNull();
    const [[update]] = watchPosition.mock.calls;
    act(() => update({ coords: { speed: 10 } }));
    fireEvent.change(screen.getByLabelText('Engine load'), {
      target: { value: '0' },
    });
    expect(screen.getByText('22 mph')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'GPS', pressed: true }));
    expect(clearWatch).toHaveBeenCalledWith(42);
    expect(screen.getByText('22 mph')).toBeInTheDocument();
    expect(screen.getByLabelText('Throttle')).toHaveValue('0');
  });

  it('unmounting stops GPS tracking and releases the ringing bell', () => {
    const { watchPosition, clearWatch } = mockGeolocation();
    const { unmount } = render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    fireEvent.click(screen.getByText('Bell'));
    expect(watchPosition).toHaveBeenCalledOnce();
    expect(clearWatch).not.toHaveBeenCalled();
    expect(Howl.prototype.loop).not.toHaveBeenCalled();

    unmount();
    expect(clearWatch).toHaveBeenCalledWith(42);
    expect(Howl.prototype.loop).toHaveBeenCalledWith(false, 7);
  });

  it('one engine spins up at rest with the brake applied and unmount stops it', async () => {
    enableFakeClock();
    const { unmount } = render(<App />, { reactStrictMode: true });
    await settle();
    expect(startEngine).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.anything(),
      true
    );
    expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0);
    advance.mockClear();
    vi.advanceTimersByTime(100);
    expect(advance).toHaveBeenCalledTimes(4);
    unmount();
    expect(stop).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(100);
    expect(advance).toHaveBeenCalledTimes(4);
  });

  it('starts in Brake without an engine switch', async () => {
    render(<App />, { reactStrictMode: true });
    await settle();
    expect(screen.getByText('Brake applied')).toBeInTheDocument();
    expect(screen.getByLabelText('Throttle')).toHaveValue('-1');
    expect(screen.queryByRole('button', { name: 'Engine' })).toBeNull();
  });

  it('blocked audio runs the engine on the suspended clock until the first gesture', async () => {
    const resume = stubAudioContext('suspended');
    render(<App />);
    await settle();
    expect(startEngine).toHaveBeenCalledOnce();
    expect(resume).not.toHaveBeenCalled();
    expect(screen.getByText('Brake applied')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(resume).toHaveBeenCalledOnce();
  });

  it('switching the bell off disables looping for the active ring', () => {
    render(<App />);
    fireEvent.click(screen.getByText('Bell'));
    expect(screen.getByText('Ringing')).toBeInTheDocument();
    expect(Howl.prototype.play).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText('Bell'));
    expect(screen.getByText('Not Ringing')).toBeInTheDocument();
    expect(Howl.prototype.loop).toHaveBeenCalledWith(false, 7);
    expect(Howl.prototype.once).toHaveBeenCalledWith(
      'fade',
      expect.any(Function),
      7
    );
  });

  it.each(['mouse', 'touch', 'pen'])(
    'hold and release a whistle (%s)',
    async (pointerType) => {
      const pointer = { pointerId: 1, pointerType, button: 0 };
      render(<App />);
      const whistle = screen.getByRole('button', { name: 'Whistle' });
      await interact(() => fireEvent.pointerDown(whistle, pointer));
      expect(pullWhistle).toHaveBeenCalledOnce();
      fireEvent.pointerMove(whistle, { ...pointer, clientY: 20 });
      expect(pressure).toHaveBeenCalledWith(0.93);
      fireEvent.keyDown(whistle, { key: 'ArrowDown' });
      expect(pressure).toHaveBeenCalledWith(0.88);
      fireEvent.pointerUp(whistle, pointer);
      expect(release).toHaveBeenCalledOnce();
    }
  );

  it('GPS stops chuffing at zero and resumes on the same engine', async () => {
    enableFakeClock();
    const { watchPosition } = mockGeolocation();
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    const [[update]] = watchPosition.mock.calls;
    act(() => update({ coords: { speed: 10 } }));
    await settle();
    expect(advance).toHaveBeenLastCalledWith(1, 1.09, 10 / 0.44704, 0.66);
    act(() => update({ coords: { speed: 0 } }));
    vi.advanceTimersByTime(25);
    expect(screen.getByText('GPS · Idling')).toBeInTheDocument();
    expect(advance).toHaveBeenLastCalledWith(1, 1.09, 0, 0.66);
    act(() => update({ coords: { speed: 5 } }));
    vi.advanceTimersByTime(25);
    expect(advance).toHaveBeenLastCalledWith(1, 1.09, 5 / 0.44704, 0.66);
    expect(startEngine).toHaveBeenCalledOnce();
  });

  it('GPS permission denial returns to manual control', () => {
    const { watchPosition, clearWatch } = mockGeolocation();
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    const [[, fail]] = watchPosition.mock.calls;
    act(() => fail({ code: 1 }));
    expect(screen.getByRole('status')).toHaveTextContent(/denied/iu);
    expect(
      screen.getByRole('button', { name: 'GPS', pressed: false })
    ).toBeInTheDocument();
    expect(screen.getByText('0 mph')).toBeInTheDocument();
    expect(clearWatch).toHaveBeenCalledWith(42);
  });

  it('retry clears the GPS permission error', () => {
    const { watchPosition } = mockGeolocation();
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    const [[, fail]] = watchPosition.mock.calls;
    act(() => fail({ code: 1 }));
    expect(screen.getByRole('status')).toHaveTextContent(/denied/iu);
    setThrottle(4);
    fireEvent.click(screen.getByText('GPS'));
    expect(watchPosition).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/denied/iu)).toBeNull();
  });

  it('missing GPS speed idles without losing the watch', async () => {
    enableFakeClock();
    const { watchPosition, clearWatch } = mockGeolocation();
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    const [[update]] = watchPosition.mock.calls;
    act(() => update({ coords: { speed: null } }));
    await settle();
    expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0.66);
    expect(screen.getByRole('status')).toHaveTextContent(/waiting/iu);
    expect(clearWatch).not.toHaveBeenCalled();
    act(() => update({ coords: { speed: 10 } }));
    vi.advanceTimersByTime(25);
    expect(advance).toHaveBeenLastCalledWith(1, 1.09, 10 / 0.44704, 0.66);
  });

  it('release during loading cannot play a late whistle', async () => {
    render(<App />);
    const whistle = screen.getByRole('button', { name: 'Whistle' });
    await interact(() => {
      fireEvent.pointerDown(whistle, { pointerId: 1 });
      fireEvent.pointerUp(whistle, { pointerId: 1 });
    });
    expect(fetchSample).toHaveBeenCalledWith('/sounds/Whistle.wav');
    expect(pullWhistle).not.toHaveBeenCalled();
  });

  it('speed changes during startup apply to a single engine', async () => {
    render(<App />);
    await interact(() => setThrottle(4));
    expect(startEngine).toHaveBeenCalledOnce();
    expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0.5);
  });

  it('manual controls remain available without a geolocation API', () => {
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    expect(screen.getByRole('status')).toHaveTextContent(/GPS unavailable/iu);
    setThrottle(4);
    expect(screen.getByText('Notch 4')).toBeInTheDocument();
  });

  it('manual controls remain available if GPS registration throws', () => {
    const { watchPosition } = mockGeolocation();
    watchPosition.mockImplementation(() => {
      throw new Error('GPS unavailable');
    });
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    expect(screen.getByRole('status')).toHaveTextContent(/GPS unavailable/iu);
    expect(screen.getByLabelText('Throttle')).toBeInTheDocument();
  });

  it('unmounting during loading cancels the engine', async () => {
    render(<App />).unmount();
    await settle();
    expect(fetchSample).toHaveBeenCalledWith('/sounds/OilFireLoop.wav');
    expect(startEngine).not.toHaveBeenCalled();
  });

  it('the train drives without engine audio and a tap retries a failed load', async () => {
    enableFakeClock();
    fetchSample.mockRejectedValueOnce(new Error('offline'));
    render(<App />);
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(/engine.*retry/iu);
    setThrottle(8);
    roll(2000);
    expect(screen.getByText('11 mph')).toBeInTheDocument();
    expect(startEngine).not.toHaveBeenCalled();
    await interact(() => fireEvent.pointerDown(document.body));
    expect(startEngine).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('controls expose their names and toggle states', () => {
    mockGeolocation();
    render(<App />);
    for (const name of ['Bell', 'GPS']) {
      const button = screen.getByRole('button', { name, pressed: false });
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it.each(['Enter', ' '])(
    'holding %j sounds the whistle once until keyup',
    async (key) => {
      render(<App />);
      const whistle = screen.getByRole('button', { name: 'Whistle' });
      await interact(() => fireEvent.keyDown(whistle, { key }));
      await interact(() => fireEvent.keyDown(whistle, { key, repeat: true }));
      expect(pullWhistle).toHaveBeenCalledOnce();
      expect(whistle).toHaveAttribute('aria-pressed', 'true');
      fireEvent.keyUp(whistle, { key });
      expect(release).toHaveBeenCalledOnce();
      expect(whistle).toHaveAttribute('aria-pressed', 'false');
    }
  );

  it.each(['pointerCancel', 'lostPointerCapture'] as const)(
    'whistle stops on %s only for the held pointer',
    async (event) => {
      render(<App />);
      const whistle = screen.getByRole('button', { name: 'Whistle' });
      await interact(() =>
        fireEvent.pointerDown(whistle, { pointerId: 1, button: 2 })
      );
      expect(pullWhistle).not.toHaveBeenCalled();
      await interact(() => fireEvent.pointerDown(whistle, { pointerId: 1 }));
      await interact(() => fireEvent.pointerDown(whistle, { pointerId: 3 }));
      fireEvent.pointerUp(whistle, { pointerId: 3 });
      expect(pullWhistle).toHaveBeenCalledOnce();
      expect(release).not.toHaveBeenCalled();
      fireEvent[event](whistle, { pointerId: 1 });
      expect(release).toHaveBeenCalledOnce();
    }
  );

  it('leaving the window releases a held whistle', async () => {
    render(<App />);
    await interact(() =>
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Whistle' }), {
        pointerId: 1,
      })
    );
    fireEvent.blur(window);
    expect(release).toHaveBeenCalledOnce();
  });

  it('a click without a pointer or key plays one short whistle', async () => {
    render(<App />);
    const whistle = screen.getByRole('button', { name: 'Whistle' });
    await interact(() => fireEvent.click(whistle));
    expect(pullWhistle).toHaveBeenCalledOnce();
    expect(release).toHaveBeenCalledOnce();
    expect(whistle).toHaveAttribute('aria-pressed', 'false');
  });

  it('tabbing away releases the keyboard whistle', async () => {
    render(<App />);
    const whistle = screen.getByRole('button', { name: 'Whistle' });
    await interact(() => fireEvent.keyDown(whistle, { key: 'Enter' }));
    fireEvent.blur(whistle);
    expect(release).toHaveBeenCalledOnce();
  });

  it('hiding the page releases a held whistle', async () => {
    render(<App />);
    await interact(() =>
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Whistle' }), {
        pointerId: 1,
      })
    );
    fireEvent(window, new Event('pagehide'));
    expect(release).toHaveBeenCalledOnce();
  });

  it('full throttle settles at 60 mph, and GPS takes over without drift', async () => {
    enableFakeClock();
    const { watchPosition } = mockGeolocation();
    render(<App />);
    await settle();
    setThrottle(8);
    roll(45_000);
    expect(screen.getByText('60 mph')).toBeInTheDocument();
    fireEvent.click(screen.getByText('GPS'));
    const [[update]] = watchPosition.mock.calls;
    act(() => update({ coords: { speed: 32 } }));
    roll(1000);
    expect(screen.getByText('71 mph')).toBeInTheDocument();
    expect(advance).toHaveBeenLastCalledWith(1, 1.09, 60, 0.66);
    fireEvent.click(screen.getByRole('button', { name: 'GPS', pressed: true }));
    expect(screen.getByText('60 mph')).toBeInTheDocument();
    roll(1000);
    expect(screen.getByText('56 mph')).toBeInTheDocument();
  });

  it('releasing the whistle or lowering the throttle cancels the countdown', async () => {
    const { whistle, hold } = await holdAtFullSpeed();
    expect(warning).not.toHaveBeenCalled();
    roll(4000);
    expect(screen.getByText('Overload in 1!')).toBeInTheDocument();
    fireEvent.pointerUp(whistle, { pointerId: 1 });
    roll(2000);
    await hold();
    roll(4000);
    setThrottle(7);
    roll(2000);
    expect(blowout).not.toHaveBeenCalled();
  });

  it('warns three times and waits five full seconds after restarting the countdown', async () => {
    await restartCountdown();
    roll(4999);
    expect(warning).toHaveBeenCalledTimes(3);
    expect(blowout).not.toHaveBeenCalled();
    roll(1);
    expect(blowout).toHaveBeenCalledOnce();
  });

  it('a blowout stops the engine, whistle and bell', async () => {
    await restartCountdown();
    roll(5000);
    expect(blowout).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
    expect(release).toHaveBeenCalledTimes(2);
    expect(Howl.prototype.loop).toHaveBeenCalledWith(false, 7);
  });

  it('repair after a blowout resets the throttle and lets the engine restart', async () => {
    await restartCountdown();
    roll(5000);
    fireEvent.click(screen.getByText('Fix the train!'));
    expect(screen.getByText('0 mph')).toBeInTheDocument();
    expect(screen.getByLabelText('Throttle')).toHaveValue('-1');
    await settle();
    expect(startEngine).toHaveBeenCalledTimes(2);
    expect(startEngine).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      true
    );
  });

  it('GPS at highway speed never starts a whistle countdown', async () => {
    enableFakeClock();
    const { watchPosition } = mockGeolocation();
    render(<App />);
    fireEvent.click(screen.getByText('GPS'));
    act(() => watchPosition.mock.calls[0][0]({ coords: { speed: 32 } }));
    await settle();
    await interact(() =>
      fireEvent.keyDown(screen.getByRole('button', { name: 'Whistle' }), {
        key: ' ',
      })
    );
    roll(8000);
    expect(warning).not.toHaveBeenCalled();
    expect(blowout).not.toHaveBeenCalled();
  });

  it('captures the first finger and ignores a second touch', () => {
    const { gate, grip, throttle, capture, finger } = renderThrottle();
    fireEvent.pointerDown(grip, { ...finger, clientY: 265 });
    expect(capture).toHaveBeenCalledWith(3);
    expect(throttle).toHaveValue('-1');
    fireEvent.pointerDown(gate, { ...finger, pointerId: 4, clientY: 100 });
    fireEvent.pointerUp(gate, { ...finger, pointerId: 4 });
    expect(throttle).toHaveValue('-1');
  });

  it.each(['pointerCancel', 'lostPointerCapture', 'pointerUp'] as const)(
    'the throttle tracks the captured finger outside the gate until %s',
    (end) => {
      const { gate, grip, throttle, finger } = renderThrottle();
      fireEvent.pointerDown(grip, { ...finger, clientY: 265 });
      fireEvent.pointerDown(gate, { ...finger, pointerId: 4, clientY: 100 });
      fireEvent.pointerUp(gate, { ...finger, pointerId: 4 });
      fireEvent.pointerMove(gate, { ...finger, clientX: 250, clientY: 165 });
      expect(throttle).toHaveValue('4');
      fireEvent.pointerMove(gate, { ...finger, clientX: 250, clientY: 40 });
      expect(throttle).toHaveValue('8');
      fireEvent[end](gate, { ...finger, clientY: 40 });
      fireEvent.pointerMove(gate, { ...finger, clientY: 310 });
      expect(throttle).toHaveValue('8');
      fireEvent.pointerDown(gate, { ...finger, clientY: 310 });
      expect(throttle).toHaveValue('-1');
    }
  );

  it('Escape restores focus to the expand button', async () => {
    render(<App />);
    await settle();
    setThrottle(5);
    const expand = screen.getByRole('button', {
      name: 'Expand locomotive view',
      expanded: false,
    });
    fireEvent.click(expand);
    expect(
      screen.getByRole('button', {
        name: 'Restore cab controls',
        expanded: true,
      })
    ).toBe(expand);
    const panorama = screen.getByRole('region', {
      name: 'Locomotive panorama',
    });
    expect(panorama).toHaveAttribute('tabindex', '0');
    panorama.focus();
    expect(panorama).toHaveFocus();
    fireEvent.keyDown(panorama, { key: 'Escape' });
    expect(expand).toHaveFocus();
    expect(expand).toHaveAttribute('aria-expanded', 'false');
  });

  it('expanding and restoring the view preserves the running train', async () => {
    render(<App />);
    await settle();
    setThrottle(5);
    const expand = screen.getByRole('button', {
      name: 'Expand locomotive view',
    });
    fireEvent.click(expand);
    fireEvent.keyDown(
      screen.getByRole('region', { name: 'Locomotive panorama' }),
      { key: 'Escape' }
    );
    fireEvent.click(expand);
    fireEvent.click(expand);
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByLabelText('Throttle')).toHaveValue('5');
    expect(startEngine).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
  });

  it('leaving the landscape layout restores the cab controls', () => {
    const layout = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('landscape')
        ? layout
        : Object.assign(new EventTarget(), { matches: false })
    );
    render(<App />);
    const expand = screen.getByRole('button', {
      name: 'Expand locomotive view',
    });
    fireEvent.click(expand);
    expect(expand).toHaveAttribute('aria-expanded', 'true');
    layout.matches = false;
    act(() => layout.dispatchEvent(new Event('change')));
    expect(expand).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps one lock while visible even before audio is unlocked', async () => {
    const { request, sentinels, grant } = mockWakeLock();
    stubAudioContext('suspended');
    const { unmount } = render(<App />, { reactStrictMode: true });
    await settle();
    expect(request).toHaveBeenCalledWith('screen');
    await grant();
    expect(
      sentinels.filter((lock) => !vi.mocked(lock.release).mock.calls.length)
    ).toHaveLength(1);
    unmount();
    for (const lock of sentinels) {
      expect(lock.release).toHaveBeenCalledOnce();
    }
  });

  it('a wake lock granted after unmount is released at once', async () => {
    const { request, sentinels, grant } = mockWakeLock();
    const { unmount } = render(<App />);
    await settle();
    expect(request).toHaveBeenCalledOnce();
    unmount();
    expect(sentinels[0].release).not.toHaveBeenCalled();
    await grant();
    expect(sentinels[0].release).toHaveBeenCalledOnce();
  });

  it('keeps the screen awake on the repair screen after the engine stops', async () => {
    const { request, sentinels, grant } = mockWakeLock();
    await restartCountdown();
    await grant();
    roll(5000);
    expect(screen.getByText('Fix the train!')).toBeInTheDocument();
    expect(request).toHaveBeenCalledOnce();
    expect(sentinels[0].release).not.toHaveBeenCalled();
  });

  it('hiding the page releases the wake lock and showing it reacquires', async () => {
    const { request, sentinels, grant } = mockWakeLock();
    render(<App />);
    await settle();
    setVisibility('hidden');
    expect(sentinels[0].release).not.toHaveBeenCalled();
    await grant();
    expect(sentinels[0].release).toHaveBeenCalledOnce();
    setVisibility('visible');
    expect(request).toHaveBeenCalledTimes(2);
    await grant();
    expect(sentinels[1].release).not.toHaveBeenCalled();
    setVisibility('hidden');
    expect(sentinels[1].release).toHaveBeenCalledOnce();
  });

  it('a tap replaces a lock revoked by the browser without duplicating a live lock', async () => {
    const { request, sentinels, grant } = mockWakeLock();
    render(<App />);
    await settle();
    await grant();
    fireEvent.pointerUp(document.body);
    expect(request).toHaveBeenCalledOnce();
    sentinels[0].released = true;
    fireEvent.pointerUp(document.body);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('keyboard input retries a denied wake lock without a pointer gesture', async () => {
    const { request, grant } = mockWakeLock();
    request.mockRejectedValueOnce(new Error('denied'));
    render(<App />);
    await settle();
    expect(request).toHaveBeenCalledOnce();
    const throttle = screen.getByRole('slider', { name: 'Throttle' });
    fireEvent.keyDown(throttle, { key: 'ArrowUp' });
    expect(request).toHaveBeenCalledTimes(2);
    await grant();
    fireEvent.keyDown(throttle, { key: 'ArrowDown' });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('a rejected wake lock leaves the engine running and retries later', async () => {
    const { request } = mockWakeLock();
    request.mockRejectedValueOnce(new Error('denied'));
    render(<App />);
    await settle();
    expect(startEngine).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
    fireEvent.pointerUp(document.body);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
