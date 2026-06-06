import { useState } from 'react';
import { Dropzone } from '../components/Dropzone.tsx';
import { SizeSelector } from '../components/SizeSelector.tsx';
import { FormatSelector, type ImageFormat } from '../components/FormatSelector.tsx';
import { QueueItemRow } from '../components/QueueItemRow.tsx';
import { useQueue } from '../hooks/useQueue.ts';

const IMAGE_PRESETS = [0.5, 1, 2, 5];

export function ImagePanel() {
  const [targetSizeMB, setTargetSizeMB] = useState(1);
  const [format, setFormat] = useState<ImageFormat>('original');

  const q = useQueue('/api/compress-image', 'image');
  const { items, isRunning, pendingCount, doneCount, activeItem } = q;

  const start = () =>
    q.runQueue((file) => {
      const form = new FormData();
      form.append('file', file);
      form.append('targetSizeMB', String(targetSizeMB));
      form.append('format', format);
      return form;
    });

  return (
    <div className="space-y-5">
      <Dropzone onFiles={q.addFiles} disabled={isRunning} mode="image" />

      {/* Settings — hidden while running */}
      {!isRunning && (
        <>
          <SizeSelector value={targetSizeMB} onChange={setTargetSizeMB} presets={IMAGE_PRESETS} />
          <FormatSelector value={format} onChange={setFormat} />
        </>
      )}

      {/* Queue list */}
      {items.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-terminal-text-dim text-xs uppercase tracking-widest">
              Queue — {items.length} image{items.length !== 1 ? 's' : ''}
              {activeItem && ` · processing ${items.findIndex((i) => i.localId === activeItem.localId) + 1}/${items.length}`}
            </span>
            {doneCount > 0 && !isRunning && (
              <button
                onClick={q.clearFinished}
                className="text-terminal-text-dim text-xs hover:text-terminal-text-primary transition-colors"
              >
                Clear finished
              </button>
            )}
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {items.map((item) => (
              <QueueItemRow key={item.localId} item={item} onRemove={q.removeItem} />
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      {!isRunning && items.length > 0 && pendingCount > 0 && (
        <button
          onClick={start}
          className="w-full py-3 text-sm font-bold uppercase tracking-widest border rounded transition-colors border-terminal-green text-terminal-green hover:bg-terminal-green-muted"
        >
          Compress {pendingCount} image{pendingCount !== 1 ? 's' : ''}
        </button>
      )}

      {!isRunning && items.length > 0 && pendingCount === 0 && (
        <button
          onClick={q.reset}
          className="w-full py-2 text-sm border border-terminal-border text-terminal-text-dim rounded hover:border-terminal-green-dim hover:text-terminal-text-primary transition-colors"
        >
          Start over
        </button>
      )}

      {isRunning && (
        <div className="text-terminal-text-dim text-xs uppercase tracking-widest text-center animate-pulse">
          Queue running — {pendingCount} remaining…
        </div>
      )}

      {items.length === 0 && (
        <div className="text-terminal-text-dim text-xs text-center">
          Select one or more images above to get started
        </div>
      )}
    </div>
  );
}
