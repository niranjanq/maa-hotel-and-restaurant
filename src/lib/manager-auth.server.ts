import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'maa_manager_session';
const PENDING_COOKIE_NAME = 'maa_manager_2fa_pending';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PENDING_TTL_MS = 5 * 60 * 1000;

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

/** Verify manager username & password against MANAGER_USERNAME/MANAGER_PASSWORD (or OWNER_USERNAME/OWNER_PASSWORD). */
export function verifyManagerCredentials(username: string, password: string): boolean {
  const expectedUser = (
    process.env['MANAGER_USERNAME'] ||
    process.env['OWNER_USERNAME'] ||
    'owner'
  ).trim();
  const expectedPass = (
    process.env['MANAGER_PASSWORD'] ||
    process.env['OWNER_PASSWORD'] ||
    'maa@2026'
  ).trim();
  const userBufA = Buffer.from(username.trim(), 'utf8');
  const userBufB = Buffer.from(expectedUser, 'utf8');
  const passBufA = Buffer.from(password, 'utf8');
  const passBufB = Buffer.from(expectedPass, 'utf8');
  if (userBufA.length !== userBufB.length || passBufA.length !== passBufB.length) return false;
  return timingSafeEqual(userBufA, userBufB) && timingSafeEqual(passBufA, passBufB);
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

/** Build a short-lived signed cookie proving Step 1 (username & password) passed. */
export function createManagerPending2faCookie(): string {
  const exp = Date.now() + PENDING_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp, stage: '2fa_pending' }), 'utf8').toString('base64url');
  const sig = sign(payload);
  return `${PENDING_COOKIE_NAME}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(PENDING_TTL_MS / 1000)}`;
}

/** Clear the pending 2FA cookie. */
export function clearManagerPending2faCookie(): string {
  return `${PENDING_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Verify whether the request has a valid Step 1 pending 2FA cookie. */
export function isManagerPending2fa(request: Request): boolean {
  const cookies = parseCookies(request.headers.get('cookie'));
  const token = cookies[PENDING_COOKIE_NAME];
  if (!token) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = sign(payload);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
      stage?: string;
    };
    return data.stage === '2fa_pending' && typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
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
