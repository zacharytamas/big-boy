const icons = {
  Engine: 'M9 5a8 8 0 1 0 6 0M12 2v9',
  Bell: 'M3 17q3-3 3-8a6 6 0 0 1 12 0q0 5 3 8zM10 21h4M12 2v1',
  'Bail off':
    'M2 7h12a2.5 2.5 0 1 0-2.5-2.5M2 12h20M2 17h12a2.5 2.5 0 1 1-2.5 2.5',
};
export function CabButton({
  name,
  active,
  status,
  onClick,
}: {
  name: keyof typeof icons;
  active: boolean;
  status?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="switch"
      aria-label={name}
      aria-pressed={active}
      aria-description={status}
      onClick={onClick}
    >
      <span className="rim">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={icons[name]} />
        </svg>
      </span>
      <span>{name}</span>
      {status && <span className="sr-only">{status}</span>}
    </button>
  );
}
