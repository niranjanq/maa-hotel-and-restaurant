import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import {
  clearManagerPending2faCookie,
  clearManagerSessionCookie,
  createManagerPending2faCookie,
  createManagerSessionCookie,
  isManagerAuthenticated,
  isManagerPending2fa,
  verifyManagerCredentials,
  verifyManagerPin,
} from '@/lib/manager-auth.server';

const loginSchema = z.discriminatedUnion('step', [
  z.object({
    step: z.literal('credentials'),
    username: z.string().trim().min(1, 'Please enter your username.').max(120),
    password: z.string().min(1, 'Please enter your password.').max(200),
  }),
  z.object({
    step: z.literal('pin'),
    pin: z.string().min(1, 'Please enter your manager PIN.').max(32),
  }),
]);

export const Route = createFileRoute('/api/manager/auth')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const authenticated = isManagerAuthenticated(request);
        const pendingPin = !authenticated && isManagerPending2fa(request);
        return Response.json({ authenticated, pendingPin });
      },
      POST: async ({ request }) => {
        const body = await request.json().catch(() => null);
        const parsed = loginSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Invalid login request.' },
            { status: 400 },
          );
        }

        if (parsed.data.step === 'credentials') {
          if (!verifyManagerCredentials(parsed.data.username, parsed.data.password)) {
            return Response.json({ error: 'Invalid username or password.' }, { status: 401 });
          }
          return Response.json(
            { authenticated: false, step: 'pin_required' },
            {
              status: 200,
              headers: { 'Set-Cookie': createManagerPending2faCookie() },
            },
          );
        }

        // Step 2: PIN verification requires valid Step 1 pending cookie
        if (!isManagerPending2fa(request)) {
          return Response.json(
            { error: 'Please sign in with username and password first.', resetToCredentials: true },
            { status: 401 },
          );
        }
        if (!verifyManagerPin(parsed.data.pin)) {
          return Response.json({ error: 'Invalid manager PIN.' }, { status: 401 });
        }

        const headers = new Headers();
        headers.append('Set-Cookie', clearManagerPending2faCookie());
        headers.append('Set-Cookie', createManagerSessionCookie());
        return Response.json({ authenticated: true }, { status: 200, headers });
      },
      DELETE: async () => {
        const headers = new Headers();
        headers.append('Set-Cookie', clearManagerPending2faCookie());
        headers.append('Set-Cookie', clearManagerSessionCookie());
        return Response.json({ authenticated: false }, { status: 200, headers });
      },
    },
  },
});
