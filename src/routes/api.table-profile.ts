import { createFileRoute } from '@tanstack/react-router';
import { getActiveTableProfileByToken } from '@/lib/neon-db.server';

export const Route = createFileRoute('/api/table-profile')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get('session_token')?.trim() || '';
        if (!token) {
          return Response.json({ activeProfile: null, settled: false }, { status: 400 });
        }
        const result = await getActiveTableProfileByToken(token);
        return Response.json(result, {
          headers: { 'Cache-Control': 'no-store' },
        });
      },
    },
  },
});
