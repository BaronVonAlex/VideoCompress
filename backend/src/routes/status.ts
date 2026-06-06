import { Hono } from 'hono';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { getJob, deleteJob } from '../services/jobs.ts';
import { deleteFile, scheduleCleanup } from '../utils/cleanup.ts';

export const statusRouter = new Hono();

statusRouter.get('/:jobId', (c) => {
  const { jobId } = c.req.param();
  const job = getJob(jobId);

  if (!job) {
    return c.json({ error: 'Job not found' }, 404);
  }

  return c.json({
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    pass: job.pass,
    encoder: job.encoder,
    inputSizeBytes: job.inputSizeBytes,
    outputSizeBytes: job.outputSizeBytes,
    errorMessage: job.errorMessage,
    downloadUrl: job.status === 'done' ? `/api/status/download/${jobId}` : null,
  });
});

// Called by frontend on reset, error dismissal, or starting a new job — cleans up immediately
statusRouter.delete('/:jobId', async (c) => {
  const { jobId } = c.req.param();
  const job = getJob(jobId);
  if (!job) return c.json({ ok: true }); // already gone

  await Promise.all([deleteFile(job.inputPath), deleteFile(job.outputPath)]);
  deleteJob(jobId);
  return c.json({ ok: true });
});

statusRouter.get('/download/:jobId', async (c) => {
  const { jobId } = c.req.param();
  const job = getJob(jobId);

  if (!job) {
    return c.json({ error: 'Job not found' }, 404);
  }
  if (job.status !== 'done') {
    return c.json({ error: 'Job not complete' }, 400);
  }

  let fileStat;
  try {
    fileStat = await stat(job.outputPath);
  } catch {
    return c.json({ error: 'Output file not found' }, 404);
  }

  const fileStream = createReadStream(job.outputPath);
  const webStream = new ReadableStream({
    start(controller) {
      fileStream.on('data', (chunk) => controller.enqueue(chunk));
      fileStream.on('end', () => controller.close());
      fileStream.on('error', (e) => controller.error(e));
    },
  });

  scheduleCleanup([job.inputPath, job.outputPath]);

  const contentType = job.outputContentType ?? 'video/mp4';
  const ext = job.outputExt ?? 'mp4';

  return new Response(webStream, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="compressed_${jobId}.${ext}"`,
      'Content-Length': String(fileStat.size),
    },
  });
});
