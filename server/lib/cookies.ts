import type { Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'taskora_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string | null {
  const raw = process.env['APP_URL'];
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins(req: Request): Set<string> {
  const origins = new Set<string>();
  const appOrigin = getExpectedOrigin();
  if (appOrigin) origins.add(appOrigin);

  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader = typeof forwardedHost === 'string'
    ? forwardedHost.split(',')[0].trim()
    : req.headers.host;

  if (hostHeader) {
    const forwardedProto = req.headers['x-forwarded-proto'];
    const proto =
      typeof forwardedProto === 'string'
        ? forwardedProto.split(',')[0].trim()
        : req.protocol || 'http';
    origins.add(`${proto}://${hostHeader}`);
    // Also allow http localhost during local automated testing without TLS proxy.
    if (hostHeader.startsWith('localhost:') || hostHeader.startsWith('127.0.0.1:')) {
      origins.add(`http://${hostHeader}`);
    }
  }

  return origins;
}

export function isRequestOriginAllowed(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') {
    return false;
  }
  return getAllowedOrigins(req).has(origin);
}

export function shouldUseSecureCookie(req: Request): boolean {
  if (process.env['NODE_ENV'] === 'production') return true;
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  // Treat HTTPS APP_URL as secure (e.g., AI Studio iframe over Cloud Run proxy).
  const appUrl = process.env['APP_URL'];
  if (appUrl && appUrl.startsWith('https://')) return true;
  return false;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  rawToken: string,
  expiresAt: Date,
): void {
  const secure = shouldUseSecureCookie(req);
  const maxAgeMs = Math.max(0, expiresAt.getTime() - Date.now());

  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeMs,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = shouldUseSecureCookie(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
  });
}
