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
    <div
      className={cn('flex cursor-pointer items-center rounded-lg border p-4', {
        'border-green-500 bg-green-100': active,
      })}
      onClick={toggleEngine}
    >
      <div className="flex-1 text-2xl font-bold uppercase">Engine</div>
      <div className="flex-1 text-lg">{status}</div>
    </div>
  );
}
