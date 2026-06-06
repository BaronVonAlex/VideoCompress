import { useRef, useState } from 'react';
import { makeQueueItem, type QueueItem } from '../components/QueueItemRow.tsx';

// Encapsulates the upload → process → poll → download queue shared by the video
// and image panels. The only differences are the upload endpoint and the form
// fields, so runQueue takes a buildForm callback supplied fresh on each click.
export function useQueue(endpoint: string, kind: 'video' | 'image') {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);

  // Refs so the async runner always reads fresh values
  const itemsRef = useRef<QueueItem[]>([]);
  itemsRef.current = items;
  const isRunningRef = useRef(false);

  const updateItem = (localId: string, patch: Partial<QueueItem>) => {
    setItems((prev) => prev.map((i) => (i.localId === localId ? { ...i, ...patch } : i)));
  };

  const addFiles = (files: File[]) => {
    setItems((prev) => [...prev, ...files.map((f) => makeQueueItem(f, kind))]);
  };

  const removeItem = (localId: string) => {
    setItems((prev) => prev.filter((i) => i.localId !== localId));
  };

  const clearFinished = () => {
    setItems((prev) =>
      prev.filter((i) => i.status === 'pending' || i.status === 'uploading' || i.status === 'processing')
    );
  };

  const reset = () => {
    for (const item of itemsRef.current) {
      if (item.jobId && (item.status === 'done' || item.status === 'error')) {
        fetch(`/api/status/${item.jobId}`, { method: 'DELETE' }).catch(() => {});
      }
    }
    setItems([]);
    setIsRunning(false);
    isRunningRef.current = false;
  };

  const runQueue = async (buildForm: (file: File) => FormData) => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    setIsRunning(true);

    while (true) {
      const next = itemsRef.current.find((i) => i.status === 'pending');
      if (!next) break;

      const { localId, file } = next;

      // 1. Upload
      updateItem(localId, { status: 'uploading' });

      let jobId: string;
      try {
        const res = await fetch(endpoint, { method: 'POST', body: buildForm(file) });
        const data = await res.json();
        if (!res.ok) {
          updateItem(localId, { status: 'error', errorMessage: data.error ?? 'Upload failed' });
          continue;
        }
        jobId = data.jobId;
      } catch {
        updateItem(localId, { status: 'error', errorMessage: 'Could not reach backend. Is it running?' });
        continue;
      }

      // 2. Poll until done or error
      updateItem(localId, { status: 'processing', jobId });

      await new Promise<void>((resolve) => {
        const interval = setInterval(async () => {
          try {
            const res = await fetch(`/api/status/${jobId}`);
            if (!res.ok) return;
            const job = await res.json();

            if (job.status === 'done') {
              updateItem(localId, {
                status: 'done',
                progress: 100,
                pass: job.pass,
                encoder: job.encoder,
                inputSizeBytes: job.inputSizeBytes ?? file.size,
                outputSizeBytes: job.outputSizeBytes,
                downloadUrl: job.downloadUrl,
              });
              clearInterval(interval);
              resolve();
            } else if (job.status === 'error') {
              updateItem(localId, { status: 'error', errorMessage: job.errorMessage ?? 'Encoding failed' });
              clearInterval(interval);
              resolve();
            } else {
              updateItem(localId, {
                progress: job.progress,
                pass: job.pass,
                encoder: job.encoder,
                inputSizeBytes: job.inputSizeBytes ?? file.size,
              });
            }
          } catch {
            // Network hiccup — keep polling
          }
        }, 1000);
      });
    }

    isRunningRef.current = false;
    setIsRunning(false);
  };

  const pendingCount = items.filter((i) => i.status === 'pending').length;
  const doneCount = items.filter((i) => i.status === 'done' || i.status === 'error').length;
  const activeItem = items.find((i) => i.status === 'uploading' || i.status === 'processing');

  return {
    items,
    isRunning,
    addFiles,
    removeItem,
    clearFinished,
    reset,
    runQueue,
    pendingCount,
    doneCount,
    activeItem,
  };
}
