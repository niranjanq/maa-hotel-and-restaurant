import { createFileRoute } from '@tanstack/react-router';
import { getSessionByToken } from '@/lib/neon-db.server';
import { getSealedTableSessionQueries } from '@/lib/neon-realtime.server';

async function handleSessionRealtime(sessionToken: string): Promise<Response> {
  if (!sessionToken.trim()) {
    return Response.json({ error: 'session_token required.' }, { status: 401 });
  }
  const session = await getSessionByToken(sessionToken);
  if (!session) {
    return Response.json({ error: 'Session not found.' }, { status: 404 });
  }
  if (session.status === 'PAID_CLOSED') {
    return Response.json(
      { url: null, sessionQuery: null, ordersQuery: null, settled: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
  try {
    const payload = await getSealedTableSessionQueries(session.id);
    return Response.json({ ...payload, settled: false }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json(
      { url: null, sessionQuery: null, ordersQuery: null, fallback: 'sse', settled: false },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const Route = createFileRoute('/api/session/realtime')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get('session_token') || '';
        return handleSessionRealtime(token);
      },
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { session_token?: string } | null;
        return handleSessionRealtime(body?.session_token || '');
      },
    },
  },
});
