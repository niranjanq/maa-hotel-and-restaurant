import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'maa_manager_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getPin(): string {
  return (process.env['MANAGER_PIN'] || '1234').trim();
}

function getSecret(): string {
  return process.env['MANAGER_SESSION_SECRET'] || `${getPin()}::maa-hotel-manager-secret`;
}

function sign(payload: string): string {
  return createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

/** Verify the submitted PIN against MANAGER_PIN from .env. */
export function verifyManagerPin(pin: string): boolean {
  const expected = Buffer.from(getPin(), 'utf8');
  const actual = Buffer.from(pin.trim(), 'utf8');
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

/** Build a signed Set-Cookie header value for an authenticated manager session. */
export function createManagerSessionCookie(): string {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp }), 'utf8').toString('base64url');
  const sig = sign(payload);
  return `${COOKIE_NAME}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
}

/** Clear the manager session cookie. */
export function clearManagerSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function parseCookies(header: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = val;
  }
  return result;
}

/** Check whether the incoming request carries a valid manager session cookie. */
export function isManagerAuthenticated(request: Request): boolean {
  const cookies = parseCookies(request.headers.get('cookie'));
  const token = cookies[COOKIE_NAME];
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = sign(payload);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

/** Return a standard 401 JSON response when manager auth is missing or expired. */
export function unauthorizedManagerResponse(): Response {
  return Response.json({ error: 'Manager authentication required.' }, { status: 401 });
}
