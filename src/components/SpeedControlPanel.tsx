import cn from 'classnames';
import { PropsWithChildren } from 'react';
import { SnapshotFrom } from 'xstate';
import { speedMachine } from '../machines/speedMachine';

interface SpeedControlPanelProps {
  speedMachine: SnapshotFrom<typeof speedMachine>;
  increaseSpeed: () => void;
  decreaseSpeed: () => void;
  toggleAuto: () => void;
}

const SpeedButton = ({
  children,
  label,
  onClick,
}: PropsWithChildren<{ label: string; onClick: () => void }>) => (
  <button
    type="button"
    aria-label={label}
    className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-sm border bg-gray-200 text-2xl font-bold select-none"
    onClick={onClick}
  >
    {children}
  </button>
);

/**
 * The control panel for showing the current speed of the engine and manipulating it
 * manually if desired.
 */
export default function SpeedControlPanel({
  speedMachine,
  decreaseSpeed,
  increaseSpeed,
  toggleAuto,
}: SpeedControlPanelProps) {
  const { mph } = speedMachine.context;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-4 border-black p-3 text-2xl min-[400px]:p-4">
      <div className="flex items-center gap-2 font-bold">
        <button
          type="button"
          title="Automatic speed"
          aria-label="Automatic speed"
          aria-pressed={speedMachine.matches('auto')}
          onClick={toggleAuto}
          className={cn(
            'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-sm border',
            {
              'bg-gray-500': speedMachine.matches('static'),
              'bg-blue-700': speedMachine.matches('auto'),
            }
          )}
        >
          ✨
        </button>
        <div className="text-lg min-[400px]:text-2xl">SPEED</div>
      </div>
      <div className="flex items-center justify-between gap-2 max-[360px]:has-[button]:w-full">
        {speedMachine.can({ type: 'MANUAL_SPEED_DECREASE' }) ? (
          <SpeedButton label="Decrease speed" onClick={decreaseSpeed}>
            -
          </SpeedButton>
        ) : null}
        <div
          aria-live={speedMachine.matches('auto') ? 'off' : 'polite'}
          className="text-lg tabular-nums"
        >
          {mph === null ? '—' : Math.floor(mph)} mph
        </div>
        {speedMachine.can({ type: 'MANUAL_SPEED_INCREASE' }) ? (
          <SpeedButton label="Increase speed" onClick={increaseSpeed}>
            +
          </SpeedButton>
        ) : null}
      </div>
    </div>
  );
}
