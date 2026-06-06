import { useEffect, useState } from 'react';
import { GpuBadge } from './components/GpuBadge.tsx';
import { VideoPanel } from './panels/VideoPanel.tsx';
import { ImagePanel } from './panels/ImagePanel.tsx';

interface EncoderInfo {
  encoder: string;
  label: string;
}

type Tab = 'video' | 'image';

export default function App() {
  const [tab, setTab] = useState<Tab>('video');
  const [encoderInfo, setEncoderInfo] = useState<EncoderInfo | null>(null);

  useEffect(() => {
    fetch('/api/encoder')
      .then((r) => r.json())
      .then((d: EncoderInfo) => setEncoderInfo(d))
      .catch(() => {});
  }, []);

  const tabClass = (t: Tab) =>
    `flex-1 py-2 text-xs font-bold uppercase tracking-widest border rounded transition-colors
     ${tab === t
       ? 'border-terminal-green text-terminal-green bg-terminal-green-muted'
       : 'border-terminal-border text-terminal-text-dim hover:border-terminal-green-dim hover:text-terminal-text-primary'
     }`;

  return (
    <div className="min-h-screen bg-terminal-bg flex flex-col items-center justify-center p-4">
      {/* Header */}
      <div className="w-full max-w-lg mb-8">
        <div className="flex items-center justify-between">
          <h1 className="text-terminal-green text-xl font-bold tracking-widest uppercase">
            Compress
          </h1>
          {tab === 'video' && encoderInfo && (
            <GpuBadge encoder={encoderInfo.encoder} label={encoderInfo.label} />
          )}
        </div>
        <div className="h-px bg-terminal-border mt-2" />
      </div>

      {/* Main card */}
      <div className="w-full max-w-lg bg-terminal-surface border border-terminal-border rounded p-6 space-y-5">
        {/* Tabs */}
        <div className="flex gap-2">
          <button onClick={() => setTab('video')} className={tabClass('video')}>
            Video
          </button>
          <button onClick={() => setTab('image')} className={tabClass('image')}>
            Image
          </button>
        </div>

        {tab === 'video' ? <VideoPanel /> : <ImagePanel />}
      </div>

      {/* Footer */}
      <div className="mt-6 text-terminal-text-dim text-xs text-center">
        Local only · No data leaves your machine · Powered by FFmpeg
      </div>
    </div>
  );
}
