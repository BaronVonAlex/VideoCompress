import { useState } from 'react';
import { Dropzone } from '../components/Dropzone.tsx';
import { SizeSelector } from '../components/SizeSelector.tsx';
import { QueueItemRow } from '../components/QueueItemRow.tsx';
import { useQueue } from '../hooks/useQueue.ts';

export function VideoPanel() {
  const [targetSizeMB, setTargetSizeMB] = useState(8);
  const [preferGpu, setPreferGpu] = useState(true);

  const q = useQueue('/api/compress', 'video');
  const { items, isRunning, pendingCount, doneCount, activeItem } = q;

  const start = () =>
    q.runQueue((file) => {
      const form = new FormData();
      form.append('file', file);
      form.append('targetSizeMB', String(targetSizeMB));
      form.append('preferGpu', String(preferGpu));
      return form;
    });

  const GpuToggle = ({ compact }: { compact?: boolean }) => (
    <label className={`flex items-center gap-${compact ? '2' : '3'} cursor-pointer select-none ${compact ? 'shrink-0' : ''}`}>
      <div
        onClick={() => setPreferGpu((v) => !v)}
        className={`w-10 h-5 rounded-full border transition-colors relative
          ${preferGpu ? 'bg-terminal-green-muted border-terminal-green' : 'bg-terminal-surface border-terminal-border'}`}
      >
        <span
          className={`absolute top-0.5 w-4 h-4 rounded-full transition-transform
            ${preferGpu ? 'translate-x-5 bg-terminal-green' : 'translate-x-0.5 bg-terminal-text-dim'}`}
        />
      </div>
      <span className="text-terminal-text-dim text-xs uppercase tracking-widest">
        {compact ? (preferGpu ? 'GPU' : 'CPU') : preferGpu ? 'GPU accelerated' : 'CPU (best quality)'}
      </span>
    </label>
  );

  return (
    <div className="space-y-5">
      <Dropzone onFiles={q.addFiles} disabled={isRunning} mode="video" />

      {/* Settings — before anything is queued */}
      {!isRunning && items.length === 0 && (
        <>
          <SizeSelector value={targetSizeMB} onChange={setTargetSizeMB} />
          <GpuToggle />
        </>
      )}

      {/* Settings — with files queued but not running */}
      {!isRunning && items.length > 0 && (
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <SizeSelector value={targetSizeMB} onChange={setTargetSizeMB} />
          </div>
          <GpuToggle compact />
        </div>
      )}

      {/* Queue list */}
      {items.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-terminal-text-dim text-xs uppercase tracking-widest">
              Queue — {items.length} video{items.length !== 1 ? 's' : ''}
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
          Compress {pendingCount} video{pendingCount !== 1 ? 's' : ''}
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
          Select one or more videos above to get started
        </div>
      )}
    </div>
  );
}
