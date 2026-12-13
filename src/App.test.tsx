import { beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Howl } from 'howler';
import { startEngine } from './sound/engine';
import { pullWhistle } from './sound/whistle';
import { createMixer } from './sound/mixer';
import App from './App';

vi.mock('howler');

vi.mock('./sound/engine');
vi.mock('./sound/whistle');
vi.mock('./sound/mixer');

const advance = vi.fn(),
  stop = vi.fn(),
  release = vi.fn(),
  pressure = vi.fn();
const bailSource = {
  start: vi.fn(),
  stop: vi.fn(),
  connect: vi.fn(),
  onended: null as (() => void) | null,
};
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
      createBufferSource = () => bailSource;
    }
  );
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  vi.mocked(createMixer).mockImplementation(
    (ctx) =>
      ({
        ctx,
        gain: () => ({ gain: { setTargetAtTime: vi.fn() } }),
      }) as unknown as ReturnType<typeof createMixer>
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

function roll(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

test('manual throttle builds speed over time, coasts with no exhaust and brakes to a stop', async () => {
  useClock();
  render(<App />);
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  await act(async () => fireEvent.click(screen.getByText('Engine')));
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
  fireEvent.click(screen.getByText('Manual'));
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

test('the engine schedules at the current speed, then stops', async () => {
  render(<App />);
  await act(async () => fireEvent.click(screen.getByText('Engine')));
  expect(screen.getByText('Idling')).toBeInTheDocument();
  expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0);
  fireEvent.click(screen.getByText('Engine'));
  expect(stop).toHaveBeenCalledOnce();
  expect(screen.getByText('Not Running')).toBeInTheDocument();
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
  await act(async () => fireEvent.click(screen.getByText('Engine')));
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, 10 / 0.44704, 0.66);
  act(() => update({ coords: { speed: 0 } }));
  vi.advanceTimersByTime(25);
  expect(screen.getByText('Idling')).toBeInTheDocument();
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, 0, 0.66);
  act(() => update({ coords: { speed: 5 } }));
  vi.advanceTimersByTime(25);
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, 5 / 0.44704, 0.66);
  expect(startEngine).toHaveBeenCalledOnce();
});

test('the engine starts from idle and switching off lets it coast', async () => {
  useClock();
  render(<App />);
  setThrottle(8);
  roll(500);
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  await act(async () => fireEvent.click(screen.getByText('Engine')));
  expect(startEngine).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    true
  );
  roll(1000);
  fireEvent.click(screen.getByText('Engine'));
  roll(1000);
  expect(screen.getByText('4 mph')).toBeInTheDocument();
  roll(4000);
  expect(screen.getByText('0 mph')).toBeInTheDocument();
});

test('GPS permission denial returns to manual control and retry clears the message', () => {
  const { watchPosition, clearWatch } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('GPS'));
  const [, fail] = watchPosition.mock.calls[0];
  act(() => fail({ code: 1 }));
  expect(screen.getByRole('status')).toHaveTextContent(/denied/i);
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
  await act(async () => fireEvent.click(screen.getByText('Engine')));
  expect(advance).toHaveBeenCalledWith(1, 1.09, 0, 0.66);
  expect(screen.getByRole('status')).toHaveTextContent(/waiting/i);
  expect(clearWatch).not.toHaveBeenCalled();
  act(() => update({ coords: { speed: 10 } }));
  vi.advanceTimersByTime(25);
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, 10 / 0.44704, 0.66);
});

test('rapid restart leaves one scheduler and unmount stops it', async () => {
  useClock();
  const { unmount } = render(<App />);
  const toggle = screen.getByText('Engine');
  await act(async () => fireEvent.click(toggle));
  fireEvent.click(toggle);
  await act(async () => fireEvent.click(toggle));
  expect(stop).toHaveBeenCalledOnce();
  advance.mockClear();
  vi.advanceTimersByTime(100);
  expect(advance).toHaveBeenCalledTimes(4);
  unmount();
  vi.advanceTimersByTime(100);
  expect(stop).toHaveBeenCalledTimes(2);
  expect(advance).toHaveBeenCalledTimes(4);
});

test('release during loading cannot play a late whistle', async () => {
  render(<App />);
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  await act(async () => {
    fireEvent.pointerDown(whistle, { pointerId: 1 });
    fireEvent.pointerUp(whistle, { pointerId: 1 });
  });
  expect(fetchSample).toHaveBeenCalledOnce();
  expect(pullWhistle).not.toHaveBeenCalled();
});

test('speed changes during startup apply to a single engine', async () => {
  render(<App />);
  await act(async () => {
    fireEvent.click(screen.getByText('Engine'));
    setThrottle(4);
  });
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

test('turning off during loading cancels playback', async () => {
  render(<App />);
  const toggle = screen.getByText('Engine');
  await act(async () => {
    fireEvent.click(toggle);
    fireEvent.click(toggle);
  });
  expect(fetchSample).toHaveBeenCalled();
  expect(startEngine).not.toHaveBeenCalled();
});

test('a failed sample can be retried', async () => {
  fetchSample.mockRejectedValueOnce(new Error('offline'));
  render(<App />);
  const toggle = screen.getByText('Engine');
  await act(async () => fireEvent.click(toggle));
  expect(screen.getByRole('alert')).toHaveTextContent(/retry/i);
  expect(toggle.closest('button')).toHaveAttribute('aria-pressed', 'false');
  await act(async () => fireEvent.click(toggle));
  expect(startEngine).toHaveBeenCalledOnce();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('bail off can end naturally or be stopped independently', async () => {
  render(<App />);
  const button = screen.getByRole('button', { name: 'Bail off' });
  await act(async () => fireEvent.click(button));
  expect(bailSource.start).toHaveBeenCalledOnce();
  act(() => bailSource.onended?.());
  expect(button).toHaveAttribute('aria-pressed', 'false');
  await act(async () => fireEvent.click(button));
  fireEvent.click(button);
  expect(bailSource.stop).toHaveBeenCalledOnce();
  expect(startEngine).not.toHaveBeenCalled();
});

test('controls expose their names and toggle states', () => {
  mockGeolocation();
  render(<App />);
  for (const name of ['Engine', 'Bell', 'Bail off']) {
    const button = screen.getByRole('button', { name, pressed: false });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  }
  fireEvent.click(
    screen.getByRole('button', { name: 'Automatic speed', pressed: false })
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Manual', pressed: false })
  );
  expect(
    screen.getByRole('button', { name: 'Manual', pressed: true })
  ).toBeInTheDocument();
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
  await act(async () => fireEvent.click(screen.getByText('Engine')));
  setThrottle(8);
  roll(45000);
  expect(screen.getByText('60 mph')).toBeInTheDocument();
  fireEvent.click(screen.getByText('GPS'));
  const [update] = watchPosition.mock.calls[0];
  act(() => update({ coords: { speed: 32 } }));
  roll(1000);
  expect(screen.getByText('71 mph')).toBeInTheDocument();
  expect(advance).toHaveBeenLastCalledWith(1, 1.09, 60, 0.66);
  fireEvent.click(screen.getByText('Manual'));
  expect(screen.getByText('60 mph')).toBeInTheDocument();
  roll(1000);
  expect(screen.getByText('56 mph')).toBeInTheDocument();
});
