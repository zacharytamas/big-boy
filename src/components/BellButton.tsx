import cn from 'classnames';

interface BellButtonProps {
  ringing: boolean;
  toggleRinging(): void;
}

export default function BellButton({
  ringing,
  toggleRinging,
}: BellButtonProps) {
  return (
    <button
      type="button"
      aria-label="Bell"
      aria-pressed={ringing}
      className={cn(
        'flex cursor-pointer items-center rounded-lg border p-4 text-left',
        {
          'border-green-500 bg-green-100': ringing,
        }
      )}
      onClick={toggleRinging}
    >
      <span className="flex-1 text-2xl font-bold uppercase">Bell</span>
      <span className="flex-1 text-lg">
        {ringing ? `Ringing` : `Not Ringing`}
      </span>
    </button>
  );
}
