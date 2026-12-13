import { beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Howl } from 'howler';
import { startEngine } from './sound/engine';
import { pullWhistle } from './sound/whistle';
import { createMixer } from './sound/mixer';
import { blowout, warning } from './sound/blowout';
import App from './App';

vi.mock('howler');
vi.mock('./components/blast');
vi.mock('./sound/blowout');

vi.mock('./sound/engine');
vi.mock('./sound/whistle');
vi.mock('./sound/mixer');

const advance = vi.fn(),
  stop = vi.fn(),
  release = vi.fn(),
  pressure = vi.fn();
const fetchSample = vi.fn(async () => new Response(new ArrayBuffer(1)));

beforeEach(() => {
  vi.stubGlobal('fetch', fetchSample);
  vi.stubGlobal(
    'AudioContext',
    class {
      currentTime = 1;
      state = 'running';
      decodeAudioData = async () => ({});
      close = vi.fn();
    }
  );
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

function setThrottle(notch: number) {
  fireEvent.change(screen.getByRole('slider', { name: 'Throttle' }), {
    target: { value: String(notch) },
  });
}

// Let the engine samples that load on mount finish decoding.
const settle = () => act(async () => {});

function roll(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

test('manual throttle builds speed over time, coasts with no exhaust and brakes to a stop', async () => {
  useClock();
  render(<App />);
  await settle();
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  setThrottle(8);
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  roll(2000);
  expect(screen.getByText('11 mph')).toBeInTheDocument();
  setThrottle(0);
  roll(1000);
  expect(screen.getByText('10 mph')).toBeInTheDocument();
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, expect.any(Number), 0);
  setThrottle(-1);
  roll(1300);
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  expect(screen.getByText('Brake applied')).toBeInTheDocument();
  expect(startEngine).toHaveBeenCalledOnce();
});

function mockGeolocation() {
  const watchPosition = vi.fn().mockReturnValue(42);
  const clearWatch = vi.fn();
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition, clearWatch },
  });
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
  });
  return { watchPosition, clearWatch };
}

test('automatic speed follows GPS until the user returns to manual control', () => {
  const { watchPosition, clearWatch } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  expect(screen.queryByLabelText('Throttle')).toBeNull();
  const [update] = watchPosition.mock.calls[0];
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

test('unmounting stops GPS tracking and releases the ringing bell', () => {
  const { watchPosition, clearWatch } = mockGeolocation();
  const { unmount } = render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  fireEvent.click(screen.getByText('Bell'));
  expect(watchPosition).toHaveBeenCalledTimes(1);
  expect(clearWatch).not.toHaveBeenCalled();
  expect(Howl.prototype.loop).not.toHaveBeenCalled();

  unmount();
  expect(clearWatch).toHaveBeenCalledWith(42);
  expect(Howl.prototype.loop).toHaveBeenCalledWith(false, 7);
});

test('one engine spins up at rest with the brake applied and unmount stops it', async () => {
  useClock();
  const { unmount } = render(<App />, { reactStrictMode: true });
  await settle();
  expect(startEngine).toHaveBeenCalledOnce();
  expect(startEngine).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    true
  );
  expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0);
  expect(screen.getByText('Brake applied')).toBeInTheDocument();
  expect(screen.getByLabelText('Throttle')).toHaveValue('-1');
  expect(screen.queryByRole('button', { name: 'Engine' })).toBeNull();
  advance.mockClear();
  vi.advanceTimersByTime(100);
  expect(advance).toHaveBeenCalledTimes(4);
  unmount();
  vi.advanceTimersByTime(100);
  expect(stop).toHaveBeenCalledOnce();
  expect(advance).toHaveBeenCalledTimes(4);
});

test('blocked audio runs the engine on the suspended clock until the first gesture', async () => {
  const resume = vi.fn(async () => {});
  vi.stubGlobal(
    'AudioContext',
    class {
      currentTime = 0;
      state = 'suspended';
      resume = resume;
      decodeAudioData = async () => ({});
      close = vi.fn();
    }
  );
  render(<App />);
  await settle();
  expect(startEngine).toHaveBeenCalledOnce();
  expect(resume).not.toHaveBeenCalled();
  expect(screen.getByText('Brake applied')).toBeInTheDocument();
  fireEvent.pointerDown(document.body);
  expect(resume).toHaveBeenCalledOnce();
});

test('switching the bell off disables looping for the active ring', () => {
  render(<App />);
  fireEvent.click(screen.getByText('Bell'));
  expect(screen.getByText('Ringing')).toBeInTheDocument();
  expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Bell'));
  expect(screen.getByText('Not Ringing')).toBeInTheDocument();
  expect(Howl.prototype.loop).toHaveBeenCalledWith(false, 7);
  expect(Howl.prototype.once).toHaveBeenCalledWith(
    'fade',
    expect.any(Function),
    7
  );
});

test.each(['mouse', 'touch', 'pen'])(
  'hold and release a whistle (%s)',
  async (pointerType) => {
    const pointer = { pointerId: 1, pointerType, button: 0 };
    render(<App />);
    const whistle = screen.getByRole('button', { name: 'Whistle' });
    await act(async () => fireEvent.pointerDown(whistle, pointer));
    expect(pullWhistle).toHaveBeenCalledOnce();
    fireEvent.pointerMove(whistle, { ...pointer, clientY: 20 });
    expect(pressure).toHaveBeenCalledWith(0.93);
    fireEvent.keyDown(whistle, { key: 'ArrowDown' });
    expect(pressure).toHaveBeenCalledWith(0.88);
    fireEvent.pointerUp(whistle, pointer);
    expect(release).toHaveBeenCalledOnce();
  }
);

function useClock() {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

test('GPS stops chuffing at zero and resumes on the same engine', async () => {
  useClock();
  const { watchPosition } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  const [update] = watchPosition.mock.calls[0];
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

test('GPS permission denial returns to manual control and retry clears the message', () => {
  const { watchPosition, clearWatch } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  const [, fail] = watchPosition.mock.calls[0];
  act(() => fail({ code: 1 }));
  expect(screen.getByRole('status')).toHaveTextContent(/denied/i);
  expect(
    screen.getByRole('button', { name: 'GPS', pressed: false })
  ).toBeInTheDocument();
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  expect(clearWatch).toHaveBeenCalledWith(42);
  setThrottle(4);
  fireEvent.click(screen.getByText('GPS'));
  expect(watchPosition).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/denied/i)).toBeNull();
});

test('missing GPS speed idles without losing the watch', async () => {
  useClock();
  const { watchPosition, clearWatch } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  const [update] = watchPosition.mock.calls[0];
  act(() => update({ coords: { speed: null } }));
  await settle();
  expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0.66);
  expect(screen.getByRole('status')).toHaveTextContent(/waiting/i);
  expect(clearWatch).not.toHaveBeenCalled();
  act(() => update({ coords: { speed: 10 } }));
  vi.advanceTimersByTime(25);
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, 10 / 0.44704, 0.66);
});

test('release during loading cannot play a late whistle', async () => {
  render(<App />);
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  await act(async () => {
    fireEvent.pointerDown(whistle, { pointerId: 1 });
    fireEvent.pointerUp(whistle, { pointerId: 1 });
  });
  expect(fetchSample).toHaveBeenCalledWith('/sounds/Whistle.wav');
  expect(pullWhistle).not.toHaveBeenCalled();
});

test('speed changes during startup apply to a single engine', async () => {
  render(<App />);
  await act(async () => setThrottle(4));
  expect(startEngine).toHaveBeenCalledOnce();
  expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0.5);
});

test('manual controls remain available without a geolocation API', () => {
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  expect(screen.getByRole('status')).toHaveTextContent(/GPS unavailable/i);
  setThrottle(4);
  expect(screen.getByText('Notch 4')).toBeInTheDocument();
});

test('manual controls remain available if GPS registration throws', () => {
  const { watchPosition } = mockGeolocation();
  watchPosition.mockImplementation(() => {
    throw new Error('GPS unavailable');
  });
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  expect(screen.getByRole('status')).toHaveTextContent(/GPS unavailable/i);
  expect(screen.getByLabelText('Throttle')).toBeInTheDocument();
});

test('unmounting during loading cancels the engine', async () => {
  render(<App />).unmount();
  await settle();
  expect(fetchSample).toHaveBeenCalled();
  expect(startEngine).not.toHaveBeenCalled();
});

test('the train drives without engine audio and a tap retries a failed load', async () => {
  useClock();
  fetchSample.mockRejectedValueOnce(new Error('offline'));
  render(<App />);
  await settle();
  expect(screen.getByRole('alert')).toHaveTextContent(/engine.*retry/i);
  setThrottle(8);
  roll(2000);
  expect(screen.getByText('11 mph')).toBeInTheDocument();
  expect(startEngine).not.toHaveBeenCalled();
  await act(async () => fireEvent.pointerDown(document.body));
  expect(startEngine).toHaveBeenCalledOnce();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('controls expose their names and toggle states', () => {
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

test.each(['Enter', ' '])(
  'holding %j sounds the whistle once until keyup',
  async (key) => {
    render(<App />);
    const whistle = screen.getByRole('button', { name: 'Whistle' });
    await act(async () => fireEvent.keyDown(whistle, { key }));
    await act(async () => fireEvent.keyDown(whistle, { key, repeat: true }));
    expect(pullWhistle).toHaveBeenCalledTimes(1);
    expect(whistle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyUp(whistle, { key });
    expect(release).toHaveBeenCalledOnce();
    expect(whistle).toHaveAttribute('aria-pressed', 'false');
  }
);

test.each(['pointerCancel', 'lostPointerCapture'] as const)(
  'whistle stops on %s only for the held pointer',
  async (event) => {
    render(<App />);
    const whistle = screen.getByRole('button', { name: 'Whistle' });
    await act(async () =>
      fireEvent.pointerDown(whistle, { pointerId: 1, button: 2 })
    );
    expect(pullWhistle).not.toHaveBeenCalled();
    await act(async () => fireEvent.pointerDown(whistle, { pointerId: 1 }));
    await act(async () => fireEvent.pointerDown(whistle, { pointerId: 3 }));
    fireEvent.pointerUp(whistle, { pointerId: 3 });
    expect(pullWhistle).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();
    fireEvent[event](whistle, { pointerId: 1 });
    expect(release).toHaveBeenCalledOnce();
  }
);

test('leaving the window releases a held whistle', async () => {
  render(<App />);
  await act(async () =>
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Whistle' }), {
      pointerId: 1,
    })
  );
  fireEvent.blur(window);
  expect(release).toHaveBeenCalledOnce();
});

test('a click without a pointer or key plays one short whistle', async () => {
  render(<App />);
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  await act(async () => fireEvent.click(whistle));
  expect(pullWhistle).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
  expect(whistle).toHaveAttribute('aria-pressed', 'false');
});

test('tabbing away releases the keyboard whistle', async () => {
  render(<App />);
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  await act(async () => fireEvent.keyDown(whistle, { key: 'Enter' }));
  fireEvent.blur(whistle);
  expect(release).toHaveBeenCalledOnce();
});

test('hiding the page releases a held whistle', async () => {
  render(<App />);
  await act(async () =>
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Whistle' }), {
      pointerId: 1,
    })
  );
  fireEvent(window, new Event('pagehide'));
  expect(release).toHaveBeenCalledOnce();
});

test('full throttle settles at 60 mph, and GPS takes over without drift', async () => {
  useClock();
  const { watchPosition } = mockGeolocation();
  render(<App />);
  await settle();
  setThrottle(8);
  roll(45000);
  expect(screen.getByText('60 mph')).toBeInTheDocument();
  fireEvent.click(screen.getByText('GPS'));
  const [update] = watchPosition.mock.calls[0];
  act(() => update({ coords: { speed: 32 } }));
  roll(1000);
  expect(screen.getByText('71 mph')).toBeInTheDocument();
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, 60, 0.66);
  fireEvent.click(screen.getByRole('button', { name: 'GPS', pressed: true }));
  expect(screen.getByText('60 mph')).toBeInTheDocument();
  roll(1000);
  expect(screen.getByText('56 mph')).toBeInTheDocument();
});

test('only an uninterrupted five-second whistle at full speed blows the cab apart, then repair resets it', async () => {
  useClock();
  render(<App />);
  await settle();
  fireEvent.click(screen.getByText('Bell'));
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  const hold = () =>
    act(async () => fireEvent.pointerDown(whistle, { pointerId: 1 }));
  setThrottle(8);
  await hold();
  roll(45000);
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
  setThrottle(8);
  roll(45000);
  vi.mocked(warning).mockClear();
  roll(4999);
  expect(warning).toHaveBeenCalledTimes(3);
  expect(blowout).not.toHaveBeenCalled();
  roll(1);
  expect(blowout).toHaveBeenCalledOnce();
  expect(stop).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledTimes(2);
  expect(Howl.prototype.loop).toHaveBeenCalledWith(false, 7);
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

test('GPS at highway speed never starts a whistle countdown', async () => {
  useClock();
  const { watchPosition } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  act(() => watchPosition.mock.calls[0][0]({ coords: { speed: 32 } }));
  await settle();
  await act(async () =>
    fireEvent.keyDown(screen.getByRole('button', { name: 'Whistle' }), {
      key: ' ',
    })
  );
  roll(8000);
  expect(warning).not.toHaveBeenCalled();
  expect(blowout).not.toHaveBeenCalled();
});

test.each(['pointerCancel', 'lostPointerCapture', 'pointerUp'] as const)(
  'the throttle tracks the captured finger outside the gate until %s',
  (end) => {
    const { container } = render(<App />);
    const gate = container.querySelector('.gate')!;
    const grip = container.querySelector('.grip')!;
    const track = container.querySelector('.travel')!;
    const throttle = screen.getByRole('slider', { name: 'Throttle' });
    const capture = vi.fn();
    Object.defineProperty(gate, 'setPointerCapture', { value: capture });
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(20, 100, 100, 180)
    );
    vi.spyOn(grip, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(20, 250, 100, 60)
    );
    const finger = { pointerId: 3, pointerType: 'touch', clientX: 25 };
    fireEvent.pointerDown(grip, { ...finger, clientY: 265 });
    expect(capture).toHaveBeenCalledWith(3);
    expect(throttle).toHaveValue('-1');
    fireEvent.pointerDown(gate, { ...finger, pointerId: 4, clientY: 100 });
    fireEvent.pointerUp(gate, { ...finger, pointerId: 4 });
    expect(throttle).toHaveValue('-1');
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

test('expand and restore the locomotive without restarting the train', async () => {
  render(<App />);
  await settle();
  setThrottle(5);
  const expand = screen.getByRole('button', {
    name: 'Expand locomotive view',
    expanded: false,
  });
  fireEvent.click(expand);
  expect(
    screen.getByRole('button', { name: 'Restore cab controls', expanded: true })
  ).toBe(expand);
  const panorama = screen.getByRole('region', { name: 'Locomotive panorama' });
  panorama.focus();
  expect(panorama).toHaveFocus();
  fireEvent.keyDown(panorama, { key: 'Escape' });
  expect(expand).toHaveFocus();
  expect(expand).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(expand);
  fireEvent.click(expand);
  expect(expand).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByLabelText('Throttle')).toHaveValue('5');
  expect(startEngine).toHaveBeenCalledOnce();
  expect(stop).not.toHaveBeenCalled();
});

test('leaving the landscape layout restores the cab controls', () => {
  const layout = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal('matchMedia', (query: string) =>
    query.includes('landscape')
      ? layout
      : Object.assign(new EventTarget(), { matches: false })
  );
  render(<App />);
  const expand = screen.getByRole('button', { name: 'Expand locomotive view' });
  fireEvent.click(expand);
  expect(expand).toHaveAttribute('aria-expanded', 'true');
  layout.matches = false;
  act(() => layout.dispatchEvent(new Event('change')));
  expect(expand).toHaveAttribute('aria-expanded', 'false');
});
