import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { updateJob } from './jobs.ts';

export type ImageFormat = 'original' | 'jpg' | 'webp' | 'png';

// Resolve the chosen format + input extension into a concrete output extension.
export function resolveOutputExt(format: ImageFormat, inputExt: string): string {
  const ext = inputExt.replace(/^\./, '').toLowerCase();
  if (format === 'original') return ext || 'jpg';
  return format;
}

// Lossy formats let us trade quality for size; lossless ones only respond to scaling.
function isLossy(ext: string): boolean {
  return ext === 'jpg' || ext === 'jpeg' || ext === 'webp';
}

// Build FFmpeg args for a single encode attempt at a given quality (1–100, higher = better)
// and scale factor (0–1, fraction of original dimensions).
function buildArgs(
  inputPath: string,
  outputPath: string,
  ext: string,
  quality: number,
  scale: number
): string[] {
  const args = ['-y', '-i', inputPath];

  if (scale < 1) {
    args.push('-vf', `scale=iw*${scale}:ih*${scale}`);
  }

  if (ext === 'jpg' || ext === 'jpeg') {
    // mjpeg uses -q:v 2 (best) .. 31 (worst) — invert our 1–100 quality
    const q = Math.max(2, Math.min(31, Math.round(31 - (quality / 100) * 29)));
    args.push('-q:v', String(q), '-pix_fmt', 'yuvj420p');
  } else if (ext === 'webp') {
    args.push('-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6');
  } else if (ext === 'png') {
    args.push('-c:v', 'png', '-compression_level', '9');
  }
  // Any other "original" extension (gif, bmp, tiff…) lets FFmpeg pick the encoder from the ext.

  args.push(outputPath);
  return args;
}

// Run one FFmpeg encode and return the resulting file size in bytes.
function encodeOnce(
  inputPath: string,
  outputPath: string,
  ext: string,
  quality: number,
  scale: number
): Promise<number> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', buildArgs(inputPath, outputPath, ext, quality, scale), {
      stdio: ['ignore', 'ignore', 'pipe'],
    });

    let err = '';
    proc.stderr.on('data', (d: Buffer) => (err += d.toString()));
    proc.on('error', reject);
    proc.on('close', async (code) => {
      if (code !== 0) {
        const isNotFound = err.includes('ENOENT') || code === null;
        reject(
          new Error(
            isNotFound
              ? 'ffmpeg not found. Install FFmpeg and make sure it is in your PATH (winget install ffmpeg).'
              : `FFmpeg image encode failed: ${err.slice(-300).trim()}`
          )
        );
        return;
      }
      try {
        resolve((await stat(outputPath)).size);
      } catch (e) {
        reject(e);
      }
    });
  });
}

// Progressively smaller resolution steps used when quality alone can't hit the target.
const SCALE_STEPS = [1, 0.85, 0.7, 0.55, 0.4, 0.28, 0.18, 0.1];

// Compress an image to at or under targetBytes, guaranteed, by searching quality then scale.
export async function compressImage(opts: {
  inputPath: string;
  outputPath: string;
  outputExt: string;
  targetBytes: number;
  jobId: string;
}): Promise<void> {
  const { inputPath, outputPath, outputExt, targetBytes, jobId } = opts;
  updateJob(jobId, { status: 'processing', progress: 5 });

  const ext = outputExt.toLowerCase();
  const lossy = isLossy(ext);

  // Rough attempt budget for progress reporting (binary search ≈ 7 encodes per scale).
  const maxAttempts = lossy ? SCALE_STEPS.length * 7 : SCALE_STEPS.length;
  let attempts = 0;
  const bump = () => {
    attempts++;
    updateJob(jobId, { progress: Math.min(95, 5 + Math.round((attempts / maxAttempts) * 90)) });
  };

  for (const scale of SCALE_STEPS) {
    if (lossy) {
      // Binary search for the highest quality whose output still fits the target.
      let lo = 1;
      let hi = 100;
      let bestQ = -1;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const size = await encodeOnce(inputPath, outputPath, ext, mid, scale);
        bump();
        if (size <= targetBytes) {
          bestQ = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      if (bestQ >= 0) {
        // The last attempt may have overshot — re-encode at the best quality found.
        await encodeOnce(inputPath, outputPath, ext, bestQ, scale);
        updateJob(jobId, { progress: 100 });
        return;
      }
    } else {
      // Lossless: quality is fixed, so just shrink resolution until it fits.
      const size = await encodeOnce(inputPath, outputPath, ext, 100, scale);
      bump();
      if (size <= targetBytes) {
        updateJob(jobId, { progress: 100 });
        return;
      }
    }
  }

  throw new Error(
    'Could not get this image under the target size even at minimum quality. Try a larger target.'
  );
}
