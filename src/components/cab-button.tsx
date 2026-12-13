import { useId } from 'react';

const icons = {
  GPS: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v4m0 14v4M1 12h4m14 0h4M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Bell: 'M3 17q3-3 3-8a6 6 0 0 1 12 0q0 5 3 8zM10 21h4M12 2v1',
};
export const CabButton = ({
  name,
  active,
  status,
  onClick,
}: {
  name: keyof typeof icons;
  active: boolean;
  status: string;
  onClick: () => void;
}) => {
  const description = useId();
  return (
    <button
      type="button"
      className="switch"
      aria-label={name}
      aria-pressed={active}
      aria-describedby={description}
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
      <span id={description} className="sr-only">
        {status}
      </span>
    </button>
  );
};
