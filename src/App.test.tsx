import { beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Howl, HowlCallback } from 'howler';
import App from './App';

vi.mock('howler');

beforeEach(() => {
  vi.mocked(Howl.prototype.play).mockReturnValue(7);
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

test('automatic speed follows GPS until the user returns to manual control', () => {
  const watchPosition = vi.fn().mockReturnValue(42);
  const clearWatch = vi.fn();
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition, clearWatch },
  });
  try {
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
  } finally {
    Reflect.deleteProperty(navigator, 'geolocation');
  }
});

test('the engine starts playback and fades out when switched off', () => {
  render(<App />);
  fireEvent.click(screen.getByText('Engine'));
  expect(screen.getByText('Running')).toBeInTheDocument();
  expect(Howl.prototype.play).toHaveBeenCalledTimes(1);
  vi.mocked(Howl.prototype.playing).mockReturnValue(true);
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
});

test.each([
  { input: 'mouse', press: fireEvent.mouseDown, release: fireEvent.mouseUp },
  { input: 'touch', press: fireEvent.touchStart, release: fireEvent.touchEnd },
])(
  'holding the whistle loops the sound until release ($input)',
  ({ input, press, release }) => {
    if (input === 'mouse') {
      const touch = Object.getOwnPropertyDescriptor(window, 'ontouchstart');
      if (touch) {
        Reflect.deleteProperty(window, 'ontouchstart');
        onTestFinished(() => {
          Object.defineProperty(window, 'ontouchstart', touch);
        });
      }
    }
    render(<App />);
    const whistle = screen.getByText('WHISTLE');
    press(whistle);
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
    release(whistle);
    expect(Howl.prototype.stop).toHaveBeenCalledWith(8);
    expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
  }
);
