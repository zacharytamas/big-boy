import { act, fireEvent, render, screen } from '@testing-library/react';
import { Howl, HowlCallback } from 'howler';
import App from './App';

jest.mock('howler');

beforeEach(() => {
  jest.mocked(Howl.prototype.play).mockReturnValue(7);
  jest.mocked(Howl.prototype.loop).mockReturnThis();
  jest.mocked(Howl.prototype.fade).mockReturnThis();
  jest.mocked(Howl.prototype.stop).mockReturnThis();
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
  const watchPosition = jest.fn().mockReturnValue(42);
  const clearWatch = jest.fn();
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
  jest.mocked(Howl.prototype.playing).mockReturnValue(true);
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

test('holding the whistle loops the sound until release', () => {
  render(<App />);
  const whistle = screen.getByText('WHISTLE');
  fireEvent.mouseDown(whistle);
  expect(Howl.prototype.play).toHaveBeenCalledWith('loopStart');
  const [, finishIntro] = jest.mocked(Howl.prototype.once).mock.calls[0];
  expect(Howl.prototype.once).toHaveBeenCalledWith(
    'end',
    expect.any(Function),
    7
  );
  jest.mocked(Howl.prototype.play).mockReturnValue(8);
  (finishIntro as HowlCallback)(7);
  expect(Howl.prototype.play).toHaveBeenCalledWith('loop');
  fireEvent.mouseUp(whistle);
  expect(Howl.prototype.stop).toHaveBeenCalledWith(8);
  expect(Howl.prototype.play).toHaveBeenLastCalledWith('loopEnd');
});
