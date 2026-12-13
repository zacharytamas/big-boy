import { memo } from 'react';

const Face = memo(function Face({ boiler }: { boiler: boolean }) {
  return (
    <>
      <circle
        cx="120"
        cy="120"
        r="115"
        fill="none"
        stroke="#8b7043"
        strokeWidth="0.8"
      />
      <path
        d="M 230 110 A 110 110 0 0 1 210 183"
        fill="none"
        stroke="#ad3424"
        strokeWidth="4"
      />
      {Array.from({ length: 61 }, (_, i) => {
        const angle = -125 + (i * 250) / 60;
        const major = i % 10 === 0;
        const color = i > 50 ? '#952617' : '#251f16';
        return (
          <g key={i} transform={`rotate(${angle} 120 120)`} fill={color}>
            <path
              d={`M120 11v${major ? 15 : i % 5 === 0 ? 10 : 6}`}
              stroke={color}
              strokeWidth={major ? 2.8 : i % 5 === 0 ? 2 : 1}
            />
            {major && (
              <text
                x="120"
                y="46"
                transform={`rotate(${-angle} 120 40)`}
                fontSize={boiler ? 18 : 21}
              >
                {i * (boiler ? 6 : 1)}
              </text>
            )}
          </g>
        );
      })}
      {boiler ? (
        <>
          <text x="120" y="85" fontSize="17" letterSpacing="2">
            STEAM
          </text>
          <text x="120" y="169" fontSize="22">
            PSI
          </text>
        </>
      ) : (
        <>
          <text x="120" y="79" fontSize="12" letterSpacing="1">
            BIG BOY 4014
          </text>
          <text x="120" y="95" fontSize="10" letterSpacing="2">
            M.P.H.
          </text>
          <text x="120" y="211" fontSize="9" letterSpacing="1.5">
            UNION PACIFIC
          </text>
        </>
      )}
    </>
  );
});

export function Gauge({
  value,
  boiler = false,
}: {
  value: number | null;
  boiler?: boolean;
}) {
  const angle = -125 + 250 * Math.min(1, (value ?? 0) / (boiler ? 360 : 60));
  const display = value === null ? '—' : Math.floor(value);
  return (
    <div className={boiler ? 'gauge boiler' : 'gauge speed'}>
      <div className="dial">
        <svg viewBox="0 0 240 240" aria-hidden="true" textAnchor="middle">
          <Face boiler={boiler} />
          {!boiler && (
            <>
              <rect
                x="82"
                y="157"
                width="76"
                height="32"
                rx="4"
                fill="#211b14"
                stroke="#b2915a"
                strokeWidth="2"
              />
              <text
                x="122"
                y="180"
                fontSize="21"
                fontFamily="monospace"
                fill="#ffedbd"
                letterSpacing="5"
              >
                {String(display).padStart(3, value === null ? '—' : '0')}
              </text>
            </>
          )}
          <g className="needle" style={{ transform: `rotate(${angle}deg)` }}>
            <path
              d="M116 148L117 74 120 14 123 74 124 148Z"
              fill="#9f271a"
              stroke="#711c13"
              strokeWidth=".7"
            />
          </g>
        </svg>
        <span className="hub" />
      </div>
      <span className="sr-only">
        {display} {boiler ? 'PSI' : 'mph'}
      </span>
    </div>
  );
}
