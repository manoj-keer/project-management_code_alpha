import crypto from 'node:crypto';
import { AppError } from './errors.ts';

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env['CLOUDINARY_CLOUD_NAME']?.trim();
  const apiKey = process.env['CLOUDINARY_API_KEY']?.trim();
  const apiSecret = process.env['CLOUDINARY_API_SECRET']?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

export function isAttachmentStorageConfigured(): boolean {
  return getCloudinaryConfig() !== null;
}

export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const serialized = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
}

export function getCloudinaryResourceType(mimeType: string): 'image' | 'raw' {
  return mimeType.startsWith('image/') ? 'image' : 'raw';
}

export async function uploadAttachmentToStorage(params: {
  taskId: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  fetchImpl?: typeof fetch;
}): Promise<{
  storageProvider: 'cloudinary';
  storageKey: string;
  fileUrl: string;
}> {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new AppError(
      503,
      'File attachment storage is not configured on this server.',
      'STORAGE_NOT_CONFIGURED',
    );
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `taskora/tasks/${params.taskId}`;
  const publicId = `${crypto.randomUUID()}`;
  const resourceType = getCloudinaryResourceType(params.mimeType);

  const signature = signCloudinaryParams(
    {
      folder,
      public_id: publicId,
      timestamp,
      type: 'authenticated',
    },
    config.apiSecret,
  );

  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
  form.append('file', blob, params.fileName);
  form.append('api_key', config.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('type', 'authenticated');
  form.append('signature', signature);

  let response: Response;
  try {
    response = await fetchFn(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/upload`,
      {
        method: 'POST',
        body: form,
      },
    );
  } catch {
    throw new AppError(502, 'Could not reach file storage provider.', 'STORAGE_UPLOAD_FAILED');
  }

  if (!response.ok) {
    throw new AppError(502, 'File storage provider rejected the upload.', 'STORAGE_UPLOAD_FAILED');
  }

  const body = (await response.json()) as {
    public_id?: string;
    secure_url?: string;
  };

  if (!body.public_id || !body.secure_url) {
    throw new AppError(
      502,
      'File storage provider returned an incomplete response.',
      'STORAGE_UPLOAD_FAILED',
    );
  }

  return {
    storageProvider: 'cloudinary',
    storageKey: body.public_id,
    fileUrl: body.secure_url,
  };
}

export async function deleteAttachmentFromStorage(params: {
  storageKey: string;
  mimeType: string;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new AppError(
      503,
      'File attachment storage is not configured on this server.',
      'STORAGE_NOT_CONFIGURED',
    );
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = getCloudinaryResourceType(params.mimeType);
  const signature = signCloudinaryParams(
    {
      public_id: params.storageKey,
      timestamp,
      type: 'authenticated',
    },
    config.apiSecret,
  );

  const form = new FormData();
  form.append('public_id', params.storageKey);
  form.append('api_key', config.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('type', 'authenticated');
  form.append('signature', signature);

  let response: Response;
  try {
    response = await fetchFn(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/destroy`,
      {
        method: 'POST',
        body: form,
      },
    );
  } catch {
    throw new AppError(502, 'Could not remove file from storage provider.', 'STORAGE_DELETE_FAILED');
  }

  if (!response.ok) {
    throw new AppError(
      502,
      'File storage provider failed to delete the attachment.',
      'STORAGE_DELETE_FAILED',
    );
  }
}

export function buildSignedAttachmentDeliveryUrl(params: {
  storageKey: string;
  fileUrl: string;
  mimeType: string;
}): string {
  const config = getCloudinaryConfig();
  if (!config) return params.fileUrl;

  const resourceType = getCloudinaryResourceType(params.mimeType);
  const expiresAt = Math.floor(Date.now() / 1000) + 300; // 5-minute signed download link
  const toSign = `${params.storageKey}--${expiresAt}`;
  const sigRaw = crypto
    .createHash('sha1')
    .update(toSign + config.apiSecret)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .slice(0, 8);

  return `https://res.cloudinary.com/${encodeURIComponent(config.cloudName)}/${resourceType}/authenticated/s--${sigRaw}--/${encodeURI(params.storageKey)}`;
}
