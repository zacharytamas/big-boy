import cn from 'classnames';

interface EngineButtonProps {
  active: boolean;
  moving: boolean;
  toggleEngine(): void;
}

export default function EngineButton({
  active,
  moving,
  toggleEngine,
}: EngineButtonProps) {
  const status = !active ? 'Not Running' : moving ? 'Running' : 'Idling';
  return (
    <button
      type="button"
      aria-description={status}
      aria-label="Engine"
      aria-pressed={active}
      className={cn(
        'flex cursor-pointer items-center rounded-lg border p-4 text-left',
        {
          'border-green-500 bg-green-100': active,
        }
      )}
      onClick={toggleEngine}
    >
      <span className="flex-1 text-2xl font-bold uppercase">Engine</span>
      <span className="flex-1 text-lg">{status}</span>
    </button>
  );
}
