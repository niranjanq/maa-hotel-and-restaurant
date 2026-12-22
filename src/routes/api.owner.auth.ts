import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import {
  clearOwnerSessionCookie,
  createOwnerSessionCookie,
  isOwnerAuthenticated,
  verifyOwnerCredentials,
} from '@/lib/owner-auth.server';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Please enter your username.').max(120),
  password: z.string().min(1, 'Please enter your password.').max(200),
});

export const Route = createFileRoute('/api/owner/auth')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        return Response.json({ authenticated: isOwnerAuthenticated(request) });
      },
      POST: async ({ request }) => {
        const body = await request.json().catch(() => null);
        const parsed = loginSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? 'Please enter username and password.' },
            { status: 400 },
          );
        }
        if (!verifyOwnerCredentials(parsed.data.username, parsed.data.password)) {
          return Response.json({ error: 'Invalid username or password.' }, { status: 401 });
        }
        return Response.json(
          { authenticated: true },
          {
            status: 200,
            headers: { 'Set-Cookie': createOwnerSessionCookie() },
          },
        );
      },
      DELETE: async () => {
        return Response.json(
          { authenticated: false },
          {
            status: 200,
            headers: { 'Set-Cookie': clearOwnerSessionCookie() },
          },
        );
      },
    },
  },
});
