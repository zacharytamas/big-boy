import { beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Howl, HowlCallback } from 'howler';
import App from './App';

vi.mock('howler');

beforeEach(() => {
  vi.mocked(Howl.prototype.play).mockReturnValue(7);
  vi.mocked(Howl.prototype.playing).mockImplementation(
    (id) => id !== undefined
  );
  vi.mocked(Howl.prototype.volume as (id: number) => number).mockReturnValue(
    0.7
  );
  vi.mocked(Howl.prototype.loop).mockReturnThis();
  vi.mocked(Howl.prototype.fade).mockReturnThis();
  vi.mocked(Howl.prototype.stop).mockReturnThis();
});

test('manual controls adjust the displayed speed by one mph', () => {
  render(<App />);
  expect(screen.getByText('45 mph')).toBeInTheDocument();
  fireEvent.click(screen.getByText('+'));
  expect(screen.getByText('46 mph')).toBeInTheDocument();
  fireEvent.click(screen.getByText('-'));
  expect(screen.getByText('45 mph')).toBeInTheDocument();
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
  fireEvent.click(screen.getByText('✨'));
  expect(screen.queryByText('+')).toBeNull();
  expect(screen.queryByText('-')).toBeNull();
  const [update] = watchPosition.mock.calls[0];
  act(() => update({ coords: { speed: 10 } }));
  expect(screen.getByText('22 mph')).toBeInTheDocument();

  fireEvent.click(screen.getByText('✨'));
  expect(clearWatch).toHaveBeenCalledWith(42);
  fireEvent.click(screen.getByText('+'));
  expect(screen.getByText('23 mph')).toBeInTheDocument();
});

test('unmounting stops GPS tracking and releases the ringing bell', () => {
  const { watchPosition, clearWatch } = mockGeolocation();
  const { unmount } = render(<App />);
  fireEvent.click(screen.getByText('✨'));
  fireEvent.click(screen.getByText('Bell'));
  expect(watchPosition).toHaveBeenCalledTimes(1);
  expect(clearWatch).not.toHaveBeenCalled();
  expect(Howl.prototype.loop).not.toHaveBeenCalled();

  unmount();
  expect(clearWatch).toHaveBeenCalledWith(42);
  expect(Howl.prototype.loop).toHaveBeenCalledWith(false, 7);
});

test('the engine starts playback and fades out when switched off', () => {
  render(<App />);
  fireEvent.click(screen.getByText('Engine'));
  expect(screen.getByText('Running')).toBeInTheDocument();
  expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Engine'));
  expect(screen.getByText('Not Running')).toBeInTheDocument();
  expect(Howl.prototype.fade).toHaveBeenLastCalledWith(
    expect.any(Number),
    0,
    expect.any(Number),
    7
  );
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
  'holding the whistle loops the sound until release (%s)',
  (pointerType) => {
    const pointer = { pointerId: 1, pointerType, button: 0 };
    render(<App />);
    const whistle = screen.getByText('WHISTLE');
    fireEvent.pointerDown(whistle, pointer);
    expect(Howl.prototype.play).toHaveBeenCalledWith('loopStart');
    const [, finishIntro] = vi.mocked(Howl.prototype.once).mock.calls[0];
    expect(Howl.prototype.once).toHaveBeenCalledWith(
      'end',
      expect.any(Function),
      7
    );
    vi.mocked(Howl.prototype.play).mockReturnValue(8);
    (finishIntro as HowlCallback)(7);
    expect(Howl.prototype.play).toHaveBeenCalledWith('loop');
    fireEvent.pointerUp(whistle, pointer);
    expect(Howl.prototype.stop).toHaveBeenCalledWith(8);
    expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
  }
);

test('GPS stops chuffing at zero and resumes when the car moves', () => {
  const { watchPosition } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('✨'));
  const [update] = watchPosition.mock.calls[0];
  act(() => update({ coords: { speed: 10 } }));
  fireEvent.click(screen.getByText('Engine'));
  expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
  act(() => update({ coords: { speed: 0 } }));
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  expect(screen.getByText('Idling')).toBeInTheDocument();
  expect(Howl.prototype.fade).toHaveBeenLastCalledWith(
    expect.any(Number),
    0,
    expect.any(Number),
    7
  );
  act(() => update({ coords: { speed: 5 } }));
  expect(Howl.prototype.play).toHaveBeenCalledTimes(2);
});

test('manual speed bottoms out at zero and stays quiet until increased', () => {
  render(<App />);
  const minus = screen.getByText('-');
  for (let i = 0; i < 45; i++) fireEvent.click(minus);
  fireEvent.click(screen.getByText('Engine'));
  expect(Howl.prototype.play).not.toHaveBeenCalled();
  fireEvent.click(minus);
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  expect(screen.getByText('Idling')).toBeInTheDocument();
  fireEvent.click(screen.getByText('+'));
  expect(screen.getByText('1 mph')).toBeInTheDocument();
  expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
});

test('GPS permission denial returns to manual control and retry clears the message', () => {
  const { watchPosition, clearWatch } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('✨'));
  const [, fail] = watchPosition.mock.calls[0];
  act(() => fail({ code: 1 }));
  expect(screen.getByRole('status')).toHaveTextContent(/denied/i);
  expect(screen.getByText('0 mph')).toBeInTheDocument();
  expect(clearWatch).toHaveBeenCalledWith(42);
  fireEvent.click(screen.getByText('+'));
  fireEvent.click(screen.getByText('✨'));
  expect(watchPosition).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/denied/i)).toBeNull();
});

test('missing GPS speed pauses chuffing without losing the watch', () => {
  const { watchPosition, clearWatch } = mockGeolocation();
  render(<App />);
  fireEvent.click(screen.getByText('✨'));
  const [update] = watchPosition.mock.calls[0];
  act(() => update({ coords: { speed: null } }));
  fireEvent.click(screen.getByText('Engine'));
  expect(Howl.prototype.play).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toHaveTextContent(/waiting/i);
  expect(clearWatch).not.toHaveBeenCalled();
  act(() => update({ coords: { speed: 10 } }));
  expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
});

test('an old engine fade cannot stop restarted playback', () => {
  render(<App />);
  const toggle = screen.getByText('Engine');
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  const [, finish] = vi.mocked(Howl.prototype.once).mock.calls[0];
  vi.mocked(Howl.prototype.play).mockReturnValue(8);
  fireEvent.click(toggle);
  (finish as HowlCallback)(7);
  expect(Howl.prototype.play).toHaveBeenCalledTimes(2);
  expect(Howl.prototype.stop).not.toHaveBeenCalledWith(8);
});

test('a short whistle tap cannot start a delayed loop after release', () => {
  render(<App />);
  const whistle = screen.getByText('WHISTLE');
  fireEvent.pointerDown(whistle, { pointerId: 1, pointerType: 'touch' });
  const [, finish] = vi.mocked(Howl.prototype.once).mock.calls[0];
  fireEvent.pointerUp(whistle, { pointerId: 1, pointerType: 'touch' });
  (finish as HowlCallback)(7);
  expect(Howl.prototype.play).not.toHaveBeenCalledWith('loop');
  expect(Howl.prototype.stop).toHaveBeenCalledWith(7);
  expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
});

test('changing speed during engine startup does not create another loop', () => {
  vi.mocked(Howl.prototype.playing).mockReturnValue(false);
  render(<App />);
  fireEvent.click(screen.getByText('Engine'));
  fireEvent.click(screen.getByText('+'));
  expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
  const [, started] = vi.mocked(Howl.prototype.once).mock.calls[0];
  (started as HowlCallback)(7);
  expect(Howl.prototype.rate).toHaveBeenCalledWith(46 / 47, 7);
  expect(Howl.prototype.fade).toHaveBeenCalledWith(0, 0.7, 250, 7);
});

test('manual controls remain available without a geolocation API', () => {
  render(<App />);
  fireEvent.click(screen.getByText('✨'));
  expect(screen.getByRole('status')).toHaveTextContent(/GPS unavailable/i);
  fireEvent.click(screen.getByText('+'));
  expect(screen.getByText('1 mph')).toBeInTheDocument();
});

test('manual controls remain available if GPS registration throws', () => {
  const { watchPosition } = mockGeolocation();
  watchPosition.mockImplementation(() => {
    throw new Error('GPS unavailable');
  });
  render(<App />);
  fireEvent.click(screen.getByText('✨'));
  expect(screen.getByRole('status')).toHaveTextContent(/GPS unavailable/i);
  expect(screen.getByText('+')).toBeInTheDocument();
});

test('turning off during audio startup cancels the pending loop without fading it in', () => {
  vi.mocked(Howl.prototype.playing).mockReturnValue(false);
  render(<App />);
  const toggle = screen.getByText('Engine');
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  expect(Howl.prototype.fade).not.toHaveBeenCalled();
  const [event, started, id] = vi.mocked(Howl.prototype.once).mock.calls[0];
  expect([event, id]).toEqual(['play', 7]);
  (started as HowlCallback)(7);
  expect(Howl.prototype.stop).toHaveBeenCalledWith(7);
  expect(Howl.prototype.fade).not.toHaveBeenCalled();
});

test('controls expose their names and toggle states', () => {
  mockGeolocation();
  render(<App />);
  for (const name of ['Engine', 'Bell', 'Automatic speed']) {
    const button = screen.getByRole('button', { name, pressed: false });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  }
  fireEvent.click(screen.getByRole('button', { name: 'Increase speed' }));
  expect(screen.getByText('1 mph')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Decrease speed' }));
  expect(screen.getByText('0 mph')).toBeInTheDocument();
});

test.each(['Enter', ' '])(
  'holding %j sounds the whistle once until keyup',
  (key) => {
    render(<App />);
    const whistle = screen.getByRole('button', { name: 'Whistle' });
    fireEvent.keyDown(whistle, { key });
    fireEvent.keyDown(whistle, { key, repeat: true });
    expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
    expect(whistle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyUp(whistle, { key });
    expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
    expect(whistle).toHaveAttribute('aria-pressed', 'false');
  }
);

test.each(['pointerCancel', 'lostPointerCapture'] as const)(
  'whistle stops on %s only for the held pointer',
  (event) => {
    render(<App />);
    const whistle = screen.getByText('WHISTLE');
    fireEvent.pointerDown(whistle, { pointerId: 1, button: 2 });
    expect(Howl.prototype.play).not.toHaveBeenCalled();
    fireEvent.pointerDown(whistle, { pointerId: 1 });
    fireEvent.pointerDown(whistle, { pointerId: 3 });
    fireEvent.pointerUp(whistle, { pointerId: 3 });
    expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopStart');
    fireEvent[event](whistle, { pointerId: 1 });
    expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
  }
);

test('leaving the window releases a held whistle', () => {
  render(<App />);
  fireEvent.pointerDown(screen.getByText('WHISTLE'), { pointerId: 1 });
  fireEvent.blur(window);
  expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
});

test('a click without a pointer or key plays one short whistle', () => {
  render(<App />);
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  fireEvent.click(whistle);
  expect(Howl.prototype.play).toHaveBeenCalledWith('loopStart');
  expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
  expect(whistle).toHaveAttribute('aria-pressed', 'false');
});

test('tabbing away releases the keyboard whistle', () => {
  render(<App />);
  const whistle = screen.getByRole('button', { name: 'Whistle' });
  fireEvent.keyDown(whistle, { key: 'Enter' });
  fireEvent.blur(whistle);
  expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
});

test('hiding the page releases a held whistle', () => {
  render(<App />);
  fireEvent.pointerDown(screen.getByText('WHISTLE'), { pointerId: 1 });
  fireEvent(window, new Event('pagehide'));
  expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
});
