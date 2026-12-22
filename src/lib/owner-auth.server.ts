import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'maa_owner_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getExpectedUsername(): string {
  return (process.env['OWNER_USERNAME'] || 'owner').trim();
}

function getExpectedPassword(): string {
  return (process.env['OWNER_PASSWORD'] || 'maa@2026').trim();
}

function getSecret(): string {
  return (
    process.env['OWNER_SESSION_SECRET'] ||
    `${getExpectedUsername()}:${getExpectedPassword()}::maa-hotel-owner-secret`
  );
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function sign(payload: string): string {
  return createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

/** Verify submitted username and password against OWNER_USERNAME / OWNER_PASSWORD in .env. */
export function verifyOwnerCredentials(username: string, password: string): boolean {
  const userOk = safeEqual(username.trim(), getExpectedUsername());
  const passOk = safeEqual(password, getExpectedPassword());
  return userOk && passOk;
}

/** Build a signed Set-Cookie header value for an authenticated owner session. */
export function createOwnerSessionCookie(): string {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp, role: 'owner' }), 'utf8').toString('base64url');
  const sig = sign(payload);
  return `${COOKIE_NAME}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
}

/** Clear the owner session cookie. */
export function clearOwnerSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function parseCookies(header: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    result[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return result;
}

/** Check whether the incoming request carries a valid owner session cookie. */
export function isOwnerAuthenticated(request: Request): boolean {
  const cookies = parseCookies(request.headers.get('cookie'));
  const token = cookies[COOKIE_NAME];
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!safeEqual(sig, sign(payload))) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
      role?: string;
    };
    return parsed.role === 'owner' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

/** Return a standard 401 JSON response when owner auth is missing or expired. */
export function unauthorizedOwnerResponse(): Response {
  return Response.json({ error: 'Owner authentication required.' }, { status: 401 });
}
