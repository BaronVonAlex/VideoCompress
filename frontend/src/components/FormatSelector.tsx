export type ImageFormat = 'original' | 'jpg' | 'webp' | 'png';

const FORMATS: { value: ImageFormat; label: string }[] = [
  { value: 'original', label: 'Original' },
  { value: 'jpg', label: 'JPG' },
  { value: 'webp', label: 'WebP' },
  { value: 'png', label: 'PNG' },
];

interface Props {
  value: ImageFormat;
  onChange: (format: ImageFormat) => void;
}

export function FormatSelector({ value, onChange }: Props) {
  return (
    <div className="w-full">
      <p className="text-terminal-text-dim text-xs mb-2 uppercase tracking-widest">Output format</p>
      <div className="flex gap-2 flex-wrap">
        {FORMATS.map((f) => (
          <button
            key={f.value}
            onClick={() => onChange(f.value)}
            className={`px-3 py-1.5 text-sm border rounded transition-colors
              ${value === f.value
                ? 'border-terminal-green text-terminal-green bg-terminal-green-muted'
                : 'border-terminal-border text-terminal-text-dim hover:border-terminal-green-dim hover:text-terminal-text-primary'
              }`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
