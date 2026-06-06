import { useCallback, useState } from 'react';

type Mode = 'video' | 'image';

interface Props {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  mode?: Mode;
}

const CONFIG: Record<Mode, { accept: string; typePrefix: string; pattern: RegExp; label: string; hint: string; noun: string }> = {
  video: {
    accept: 'video/*',
    typePrefix: 'video/',
    pattern: /\.(mp4|mkv|mov|avi|webm|wmv|flv|m4v|ts|mts|m2ts)$/i,
    label: 'Drop videos here or click to browse',
    hint: 'MP4, MKV, MOV, AVI, WebM… · multiple files supported',
    noun: 'video',
  },
  image: {
    accept: 'image/*',
    typePrefix: 'image/',
    pattern: /\.(jpg|jpeg|png|webp|gif|bmp|tiff|tif)$/i,
    label: 'Drop images here or click to browse',
    hint: 'JPG, PNG, WebP, GIF… · multiple files supported',
    noun: 'image',
  },
};

export function Dropzone({ onFiles, disabled, mode = 'video' }: Props) {
  const cfg = CONFIG[mode];
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const handleFileList = useCallback(
    (fileList: FileList | File[]) => {
      const valid: File[] = [];
      const invalid: string[] = [];
      for (const f of Array.from(fileList)) {
        if (f.type.startsWith(cfg.typePrefix) || cfg.pattern.test(f.name)) {
          valid.push(f);
        } else {
          invalid.push(f.name);
        }
      }
      if (invalid.length) {
        setError(`Not a ${cfg.noun} file: ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? '…' : ''}`);
      } else {
        setError('');
      }
      if (valid.length) onFiles(valid);
    },
    [onFiles, cfg]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (disabled) return;
      handleFileList(e.dataTransfer.files);
    },
    [handleFileList, disabled]
  );

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) handleFileList(e.target.files);
      e.target.value = '';
    },
    [handleFileList]
  );

  return (
    <div className="w-full">
      <label
        className={`relative flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded transition-colors
          ${disabled ? 'opacity-50 cursor-not-allowed border-terminal-border' :
            dragging
              ? 'border-terminal-green bg-terminal-green-muted cursor-copy'
              : 'border-terminal-border hover:border-terminal-green-dim bg-terminal-surface cursor-pointer'
          }`}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          type="file"
          accept={cfg.accept}
          multiple
          disabled={disabled}
          className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
          onChange={onInputChange}
        />
        <div className="text-center pointer-events-none">
          <div className="text-2xl mb-1 text-terminal-text-dim">⬆</div>
          <div className="text-terminal-text-primary text-sm">{cfg.label}</div>
          <div className="text-terminal-text-dim text-xs mt-1">{cfg.hint}</div>
        </div>
      </label>
      {error && <p className="mt-1 text-terminal-red text-xs">{error}</p>}
    </div>
  );
}
