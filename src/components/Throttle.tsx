export function Throttle({
  gps,
  value,
  onChange,
}: {
  gps: boolean;
  value: number;
  onChange: (value: number) => void;
}) {
  const min = gps ? 0 : -1;
  const max = gps ? 100 : 8;
  const position = (max - value) / (max - min);
  const label = gps ? 'Engine load' : 'Throttle';
  const setting = gps
    ? value + '%'
    : value < 0
      ? 'Brake'
      : value === 0
        ? 'Coast'
        : 'Notch ' + value;
  return (
    <label className="lever">
      <span>{label}</span>
      <span className="gate">
        <span className="slot" />
        <span className="marks">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
        <span className="travel">
          <span className="grip" style={{ top: position * 100 + '%' }} />
        </span>
        <input
          type="range"
          aria-label={label}
          aria-orientation="vertical"
          aria-valuetext={setting}
          min={min}
          max={max}
          step="1"
          value={value}
          onChange={(e) => onChange(e.target.valueAsNumber)}
        />
      </span>
      <span className="setting">{setting}</span>
    </label>
  );
}
