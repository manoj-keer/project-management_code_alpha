export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const TEXT_LIKE_MIMES = new Set<string>(['text/plain', 'text/csv', 'application/json']);

export function sanitizeAttachmentFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? 'attachment';
  const cleaned = base
    .replace(/[\x00-\x1f\x7f"<>|:*?]/g, '')
    .trim()
    .slice(0, 180);
  return cleaned.length > 0 ? cleaned : 'attachment';
}

function looksLikeValidUtf8Text(buffer: Buffer): boolean {
  if (buffer.length === 0) return false;
  // Reject binary control characters (except \t, \n, \r) or null bytes.
  for (let i = 0; i < Math.min(buffer.length, 4096); i += 1) {
    const byte = buffer[i];
    if (byte === 0) return false;
    if (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) {
      return false;
    }
  }
  const sample = buffer.subarray(0, 4096).toString('utf8').trimStart().toLowerCase();
  // Block disguised HTML/SVG/XML payloads uploaded as .txt or .json
  if (
    sample.startsWith('<!doctype html') ||
    sample.startsWith('<html') ||
    sample.startsWith('<svg') ||
    sample.startsWith('<script')
  ) {
    return false;
  }
  return true;
}

/**
 * Inspects file magic bytes to identify the real binary signature independently of filename extensions.
 */
export function inspectFileMagicType(buffer: Buffer): string | null {
  if (buffer.length >= 8) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return 'image/png';
    }
  }

  if (buffer.length >= 3) {
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }
  }

  if (buffer.length >= 6) {
    const header6 = buffer.subarray(0, 6).toString('ascii');
    if (header6 === 'GIF87a' || header6 === 'GIF89a') {
      return 'image/gif';
    }
  }

  if (buffer.length >= 12) {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    if (riff === 'RIFF' && webp === 'WEBP') {
      return 'image/webp';
    }
  }

  if (buffer.length >= 5) {
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
      return 'application/pdf';
    }
  }

  if (buffer.length >= 4) {
    // ZIP container (DOCX / XLSX)
    if (
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05) &&
      (buffer[3] === 0x04 || buffer[3] === 0x06)
    ) {
      return 'application/zip';
    }
  }

  return null;
}

export type AttachmentValidationResult =
  | {
      valid: true;
      safeFileName: string;
      resolvedMimeType: string;
      fileSize: number;
    }
  | {
      valid: false;
      statusCode: number;
      code: string;
      message: string;
    };

export function validateAttachmentUpload(input: {
  fileName: string;
  claimedMimeType: string;
  buffer: Buffer;
}): AttachmentValidationResult {
  const safeFileName = sanitizeAttachmentFileName(input.fileName);
  const fileSize = input.buffer.length;

  if (fileSize === 0) {
    return {
      valid: false,
      statusCode: 400,
      code: 'EMPTY_FILE',
      message: 'The selected file is empty.',
    };
  }

  if (fileSize > MAX_ATTACHMENT_BYTES) {
    return {
      valid: false,
      statusCode: 413,
      code: 'FILE_TOO_LARGE',
      message: 'Attachments must be 10 MB or smaller.',
    };
  }

  const normalizedClaimed = input.claimedMimeType.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(normalizedClaimed)) {
    return {
      valid: false,
      statusCode: 400,
      code: 'UNSUPPORTED_FILE_TYPE',
      message:
        'Unsupported file type. Upload PNG, JPEG, GIF, WebP, PDF, DOCX, XLSX, TXT, CSV, or JSON files.',
    };
  }

  const detectedMagic = inspectFileMagicType(input.buffer);

  // OOXML files (docx/xlsx) use ZIP container signatures.
  if (
    normalizedClaimed ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    normalizedClaimed ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    if (detectedMagic !== 'application/zip') {
      return {
        valid: false,
        statusCode: 400,
        code: 'INVALID_FILE_SIGNATURE',
        message: 'File contents do not match a valid Office document.',
      };
    }
    return { valid: true, safeFileName, resolvedMimeType: normalizedClaimed, fileSize };
  }

  if (TEXT_LIKE_MIMES.has(normalizedClaimed)) {
    if (detectedMagic !== null || !looksLikeValidUtf8Text(input.buffer)) {
      return {
        valid: false,
        statusCode: 400,
        code: 'INVALID_FILE_SIGNATURE',
        message: 'Text attachments must contain valid plain text rather than binary or HTML content.',
      };
    }
    if (normalizedClaimed === 'application/json') {
      try {
        JSON.parse(input.buffer.toString('utf8'));
      } catch {
        return {
          valid: false,
          statusCode: 400,
          code: 'INVALID_FILE_SIGNATURE',
          message: 'JSON attachment does not contain valid JSON.',
        };
      }
    }
    return { valid: true, safeFileName, resolvedMimeType: normalizedClaimed, fileSize };
  }

  // Binary images & PDF must strictly match detected magic signature (never trust extension alone).
  if (detectedMagic !== normalizedClaimed) {
    return {
      valid: false,
      statusCode: 400,
      code: 'INVALID_FILE_SIGNATURE',
      message: 'File contents do not match the declared file type.',
    };
  }

  return {
    valid: true,
    safeFileName,
    resolvedMimeType: detectedMagic,
    fileSize,
  };
}
