import { Hono } from 'hono';
import { v4 as uuidv4 } from 'uuid';
import { join } from 'node:path';
import { writeFile, stat, mkdir } from 'node:fs/promises';
import { createJob, updateJob } from '../services/jobs.ts';
import { compressImage, resolveOutputExt, type ImageFormat } from '../services/image.ts';

const TEMP_DIR = join(process.cwd(), 'temp');
await mkdir(TEMP_DIR, { recursive: true });

const SAFETY_BUFFER = 0.97; // keep output comfortably under the requested limit

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tiff: 'image/tiff',
};

export const compressImageRouter = new Hono();

compressImageRouter.post('/', async (c) => {
  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json({ error: 'Invalid multipart form data' }, 400);
  }

  const file = formData.get('file') as File | null;
  const targetSizeMBRaw = formData.get('targetSizeMB');
  const formatRaw = String(formData.get('format') ?? 'original');

  if (!file || !(file instanceof File)) {
    return c.json({ error: 'Missing file' }, 400);
  }
  if (!targetSizeMBRaw) {
    return c.json({ error: 'Missing targetSizeMB' }, 400);
  }

  const targetSizeMB = parseFloat(String(targetSizeMBRaw));
  if (isNaN(targetSizeMB) || targetSizeMB <= 0) {
    return c.json({ error: 'Invalid targetSizeMB' }, 400);
  }

  const format = (['original', 'jpg', 'webp', 'png'].includes(formatRaw)
    ? formatRaw
    : 'original') as ImageFormat;

  const jobId = uuidv4();
  const inputExt = (file.name.split('.').pop() ?? 'jpg').toLowerCase();
  const outputExt = resolveOutputExt(format, inputExt);
  const inputPath = join(TEMP_DIR, `${jobId}_input.${inputExt}`);
  const outputPath = join(TEMP_DIR, `${jobId}_output.${outputExt}`);

  // Save upload to disk
  const buffer = await file.arrayBuffer();
  await writeFile(inputPath, Buffer.from(buffer));
  const inputStat = await stat(inputPath);

  const targetBytes = targetSizeMB * 1024 * 1024 * SAFETY_BUFFER;
  const formatLabel = (outputExt === 'jpeg' ? 'jpg' : outputExt).toUpperCase();

  const job = createJob(jobId, inputPath, outputPath, inputStat.size, formatLabel);
  updateJob(jobId, {
    kind: 'image',
    outputExt,
    outputContentType: CONTENT_TYPES[outputExt] ?? 'application/octet-stream',
  });

  // Run compression asynchronously; the frontend polls /api/status/:jobId
  compressImage({ inputPath, outputPath, outputExt, targetBytes, jobId })
    .then(async () => {
      const outputStat = await stat(outputPath);
      updateJob(jobId, {
        status: 'done',
        progress: 100,
        outputSizeBytes: outputStat.size,
      });
    })
    .catch((err: Error) => {
      updateJob(jobId, { status: 'error', errorMessage: err.message });
    });

  return c.json({ jobId, format, outputExt });
});
