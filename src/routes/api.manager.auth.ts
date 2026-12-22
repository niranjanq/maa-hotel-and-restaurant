import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import {
  clearManagerSessionCookie,
  createManagerSessionCookie,
  isManagerAuthenticated,
  verifyManagerPin,
} from '@/lib/manager-auth.server';

const pinSchema = z.object({
  pin: z.string().min(1).max(32),
});

export const Route = createFileRoute('/api/manager/auth')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        return Response.json({ authenticated: isManagerAuthenticated(request) });
      },
      POST: async ({ request }) => {
        const body = await request.json().catch(() => null);
        const parsed = pinSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: 'Please enter the manager PIN.' }, { status: 400 });
        }
        if (!verifyManagerPin(parsed.data.pin)) {
          return Response.json({ error: 'Invalid manager PIN.' }, { status: 401 });
        }
        return Response.json(
          { authenticated: true },
          {
            status: 200,
            headers: { 'Set-Cookie': createManagerSessionCookie() },
          },
        );
      },
      DELETE: async () => {
        return Response.json(
          { authenticated: false },
          {
            status: 200,
            headers: { 'Set-Cookie': clearManagerSessionCookie() },
          },
        );
      },
    },
  },
});
