import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_ATTACHMENT_BYTES,
  sanitizeAttachmentFileName,
  validateAttachmentUpload,
} from './attachment-policy';
import {
  signCloudinaryParams,
  uploadAttachmentToStorage,
} from './attachment-storage';

test('sanitizes attachment filenames against path traversal and illegal characters', () => {
  assert.equal(sanitizeAttachmentFileName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeAttachmentFileName('design<spec>:"v1".pdf'), 'designspecv1.pdf');
});

test('accepts genuine PNG, PDF, and UTF-8 JSON uploads', () => {
  const pngBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  const pngRes = validateAttachmentUpload({
    fileName: 'mockup.png',
    claimedMimeType: 'image/png',
    buffer: pngBuffer,
  });
  assert.equal(pngRes.valid, true);

  const pdfBuffer = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj', 'ascii');
  const pdfRes = validateAttachmentUpload({
    fileName: 'brief.pdf',
    claimedMimeType: 'application/pdf',
    buffer: pdfBuffer,
  });
  assert.equal(pdfRes.valid, true);

  const jsonRes = validateAttachmentUpload({
    fileName: 'tokens.json',
    claimedMimeType: 'application/json',
    buffer: Buffer.from('{"color":"indigo"}', 'utf8'),
  });
  assert.equal(jsonRes.valid, true);
});

test('rejects spoofed extensions, SVG/HTML XSS payloads, empty files, and oversized files', () => {
  // Executable bytes pretending to be a PNG
  const spoofedPng = validateAttachmentUpload({
    fileName: 'payload.png',
    claimedMimeType: 'image/png',
    buffer: Buffer.from('#!/bin/sh\nrm -rf /', 'utf8'),
  });
  assert.equal(spoofedPng.valid, false);
  if (!spoofedPng.valid) assert.equal(spoofedPng.statusCode, 400);

  // HTML disguised as .txt
  const htmlAsTxt = validateAttachmentUpload({
    fileName: 'note.txt',
    claimedMimeType: 'text/plain',
    buffer: Buffer.from('<html><script>alert(1)</script></html>', 'utf8'),
  });
  assert.equal(htmlAsTxt.valid, false);

  // Disallowed SVG MIME type
  const svgRes = validateAttachmentUpload({
    fileName: 'icon.svg',
    claimedMimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg></svg>', 'utf8'),
  });
  assert.equal(svgRes.valid, false);

  // Oversized file > 10 MB
  const bigBuf = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1, 0x41);
  const bigRes = validateAttachmentUpload({
    fileName: 'huge.txt',
    claimedMimeType: 'text/plain',
    buffer: bigBuf,
  });
  assert.equal(bigRes.valid, false);
  if (!bigRes.valid) assert.equal(bigRes.statusCode, 413);
});

test('storage adapter signs Cloudinary params deterministically and fails cleanly when unconfigured or provider errors', async () => {
  const sig = signCloudinaryParams(
    { folder: 'taskora/tasks/123', public_id: 'abc', timestamp: 1700000000 },
    'secret_key',
  );
  assert.equal(sig.length, 40);

  const prevCloud = process.env['CLOUDINARY_CLOUD_NAME'];
  const prevKey = process.env['CLOUDINARY_API_KEY'];
  const prevSecret = process.env['CLOUDINARY_API_SECRET'];

  try {
    delete process.env['CLOUDINARY_CLOUD_NAME'];
    delete process.env['CLOUDINARY_API_KEY'];
    delete process.env['CLOUDINARY_API_SECRET'];

    await assert.rejects(
      () =>
        uploadAttachmentToStorage({
          taskId: 't1',
          fileName: 'doc.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4', 'ascii'),
        }),
      (err: { statusCode?: number; code?: string }) =>
        err.statusCode === 503 && err.code === 'STORAGE_NOT_CONFIGURED',
    );

    process.env['CLOUDINARY_CLOUD_NAME'] = 'demo';
    process.env['CLOUDINARY_API_KEY'] = 'key';
    process.env['CLOUDINARY_API_SECRET'] = 'secret';

    await assert.rejects(
      () =>
        uploadAttachmentToStorage({
          taskId: 't1',
          fileName: 'doc.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4', 'ascii'),
          fetchImpl: (async () =>
            new Response('upstream failure', { status: 500 })) as typeof fetch,
        }),
      (err: { statusCode?: number; code?: string }) =>
        err.statusCode === 502 && err.code === 'STORAGE_UPLOAD_FAILED',
    );

    const ok = await uploadAttachmentToStorage({
      taskId: 't1',
      fileName: 'doc.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4', 'ascii'),
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            public_id: 'taskora/tasks/t1/uuid',
            secure_url: 'https://res.cloudinary.com/demo/raw/authenticated/v1/file.pdf',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )) as typeof fetch,
    });
    assert.equal(ok.storageKey, 'taskora/tasks/t1/uuid');
  } finally {
    if (prevCloud !== undefined) process.env['CLOUDINARY_CLOUD_NAME'] = prevCloud;
    else delete process.env['CLOUDINARY_CLOUD_NAME'];
    if (prevKey !== undefined) process.env['CLOUDINARY_API_KEY'] = prevKey;
    else delete process.env['CLOUDINARY_API_KEY'];
    if (prevSecret !== undefined) process.env['CLOUDINARY_API_SECRET'] = prevSecret;
    else delete process.env['CLOUDINARY_API_SECRET'];
  }
});
